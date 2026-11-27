import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { baseFlags, humanizeEngineError, ytdlp } from "./engine";
import { flagsForOption } from "./formats";
import type { JobProgress, JobStatus } from "./types";

/**
 * Tâches de téléchargement, gardées en mémoire.
 *
 * Chaque tâche télécharge dans son propre dossier temporaire. Le fichier est
 * ensuite envoyé au navigateur puis supprimé. Un balayage périodique supprime
 * ce qui n'a jamais été récupéré.
 */

const TMP_ROOT = process.env.DOWNLOAD_TMP_DIR || path.join(os.tmpdir(), "youdownloader");
const MAX_ACTIVE_JOBS = Number(process.env.MAX_ACTIVE_JOBS) || 3;
const JOB_TTL_MS = 30 * 60 * 1000;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;
const EMIT_THROTTLE_MS = 200;

const PROGRESS_MARK = "YDP|";
const POSTPROCESS_MARK = "YDPP|";

type Listener = (snapshot: JobProgress) => void;

interface Job extends JobProgress {
  kind: "video" | "audio";
  /** Fichiers intermédiaires vus dans la progression (image puis son pour une vidéo HD). */
  partFiles: string[];
  dir: string;
  filePath: string | null;
  createdAt: number;
  finishedAt: number | null;
  kill: (() => void) | null;
  listeners: Set<Listener>;
  lastEmit: number;
  pendingEmit: ReturnType<typeof setTimeout> | null;
}

// En développement, le rechargement à chaud réévalue ce module : on garde l'état sur globalThis.
const g = globalThis as typeof globalThis & {
  __ydJobs?: Map<string, Job>;
  __ydSweeper?: ReturnType<typeof setInterval>;
};
const jobs: Map<string, Job> = (g.__ydJobs ??= new Map());

if (!g.__ydSweeper) {
  g.__ydSweeper = setInterval(() => void sweep(), SWEEP_INTERVAL_MS);
  g.__ydSweeper.unref?.();
  void sweep();
}

/* ------------------------------------------------------------------ */
/* Lecture publique                                                    */
/* ------------------------------------------------------------------ */

function snapshot(job: Job): JobProgress {
  const { id, status, percent, speed, eta, stage, fileName, fileSize, error } = job;
  return { id, status, percent, speed, eta, stage, parts: job.partFiles.length, fileName, fileSize, error };
}

export function getJob(id: string): JobProgress | null {
  const job = jobs.get(id);
  return job ? snapshot(job) : null;
}

export function subscribe(id: string, listener: Listener): (() => void) | null {
  const job = jobs.get(id);
  if (!job) return null;
  job.listeners.add(listener);
  listener(snapshot(job));
  return () => job.listeners.delete(listener);
}

export function getJobFile(id: string): { path: string; name: string; size: number } | null {
  const job = jobs.get(id);
  if (!job || job.status !== "ready" || !job.filePath || !job.fileName || job.fileSize === null) return null;
  return { path: job.filePath, name: job.fileName, size: job.fileSize };
}

/* ------------------------------------------------------------------ */
/* Cycle de vie                                                        */
/* ------------------------------------------------------------------ */

const isActive = (s: JobStatus) => s === "queued" || s === "downloading" || s === "processing";

export type StartResult = { ok: true; id: string } | { ok: false; error: string; status: number };

export async function startJob(url: string, optionId: string): Promise<StartResult> {
  const optionFlags = flagsForOption(optionId);
  if (!optionFlags) return { ok: false, error: "Format demandé inconnu.", status: 400 };

  const active = [...jobs.values()].filter((j) => isActive(j.status)).length;
  if (active >= MAX_ACTIVE_JOBS) {
    return { ok: false, error: `Déjà ${active} téléchargements en cours. Attendez qu'un se termine.`, status: 429 };
  }

  const id = randomUUID();
  const dir = path.join(TMP_ROOT, id);
  await mkdir(dir, { recursive: true });

  const job: Job = {
    id,
    kind: optionId === "mp3" || optionId === "m4a" ? "audio" : "video",
    partFiles: [],
    status: "queued",
    percent: null,
    speed: null,
    eta: null,
    stage: "Préparation",
    parts: 0,
    fileName: null,
    fileSize: null,
    error: null,
    dir,
    filePath: null,
    createdAt: Date.now(),
    finishedAt: null,
    kill: null,
    listeners: new Set(),
    lastEmit: 0,
    pendingEmit: null,
  };
  jobs.set(id, job);

  void run(job, url, optionFlags);
  return { ok: true, id };
}

export async function cancelJob(id: string): Promise<boolean> {
  const job = jobs.get(id);
  if (!job) return false;
  if (isActive(job.status)) {
    job.kill?.();
    update(job, { status: "cancelled", stage: "Annulé" }, true);
  }
  await removeJob(id);
  return true;
}

/** Appelé une fois le fichier envoyé au navigateur. */
export async function removeJob(id: string): Promise<void> {
  const job = jobs.get(id);
  if (!job) return;
  if (job.pendingEmit) clearTimeout(job.pendingEmit);
  job.listeners.clear();
  jobs.delete(id);
  await rm(job.dir, { recursive: true, force: true }).catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Exécution                                                           */
/* ------------------------------------------------------------------ */

function update(job: Job, patch: Partial<JobProgress>, force = false) {
  // Un changement d'étape ou de statut est toujours envoyé, sinon il peut être avalé par la limitation.
  if ((patch.stage && patch.stage !== job.stage) || (patch.status && patch.status !== job.status)) force = true;
  Object.assign(job, patch);
  const now = Date.now();
  const flush = () => {
    job.pendingEmit = null;
    job.lastEmit = Date.now();
    const snap = snapshot(job);
    for (const listener of job.listeners) listener(snap);
  };
  if (force || now - job.lastEmit >= EMIT_THROTTLE_MS) {
    if (job.pendingEmit) clearTimeout(job.pendingEmit);
    flush();
  } else if (!job.pendingEmit) {
    job.pendingEmit = setTimeout(flush, EMIT_THROTTLE_MS);
  }
}

const num = (v: string | undefined) => {
  if (!v || v === "NA" || v === "None") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const POSTPROCESSOR_LABELS: Record<string, string> = {
  Merger: "Fusion audio et vidéo",
  ExtractAudio: "Conversion audio",
  FFmpegExtractAudio: "Conversion audio",
  VideoConvertor: "Conversion vidéo",
  FFmpegVideoConvertor: "Conversion vidéo",
  FixupM3u8: "Finalisation",
  MoveFiles: "Finalisation",
};

function handleLine(job: Job, line: string) {
  const progressAt = line.indexOf(PROGRESS_MARK);
  if (progressAt !== -1 && line.indexOf(POSTPROCESS_MARK) === -1) {
    const fields = line.slice(progressAt).split("|");
    const [, , downloaded, total, estimate, speed, eta] = fields;
    // Le nom de fichier est en dernier : il peut lui-même contenir des « | ».
    const fileName = fields.slice(7).join("|");
    const done = num(downloaded);
    const size = num(total) ?? num(estimate);

    // Pour une vidéo HD, yt-dlp télécharge d'abord l'image, puis le son, dans deux fichiers distincts.
    if (fileName && !job.partFiles.includes(fileName)) job.partFiles.push(fileName);
    const part = job.partFiles.length;
    const stage = job.kind === "audio" || part >= 2 ? "Audio" : part === 1 ? "Vidéo" : "Téléchargement";

    update(job, {
      status: "downloading",
      stage,
      percent: done !== null && size ? Math.min(100, (done / size) * 100) : null,
      speed: num(speed),
      eta: num(eta),
    });
    return;
  }

  const ppAt = line.indexOf(POSTPROCESS_MARK);
  if (ppAt !== -1) {
    const [, , processor] = line.slice(ppAt).split("|");
    update(job, {
      status: "processing",
      stage: POSTPROCESSOR_LABELS[processor] ?? "Finalisation",
      percent: null,
      speed: null,
      eta: null,
    });
    return;
  }

  // Ligne produite par --print after_move:filepath : le chemin final du fichier.
  const candidate = line.trim();
  if (candidate && path.isAbsolute(candidate) && path.resolve(candidate).startsWith(job.dir + path.sep)) {
    job.filePath = path.resolve(candidate);
  }
}

function lineReader(onLine: (line: string) => void) {
  let buffer = "";
  return (chunk: Buffer | string) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n|\r/);
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line) onLine(line);
  };
}

async function run(job: Job, url: string, optionFlags: Record<string, string | boolean>) {
  const stderrTail: string[] = [];

  const flags = {
    ...baseFlags,
    ...optionFlags,
    output: path.join(job.dir, "%(title).120B [%(id)s].%(ext)s"),
    quiet: true,
    progress: true,
    newline: true,
    noSimulate: true,
    print: "after_move:filepath",
    progressTemplate: [
      `download:${PROGRESS_MARK}%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(progress.filename)s`,
      `postprocess:${POSTPROCESS_MARK}%(progress.status)s|%(progress.postprocessor)s`,
    ],
    ...(process.env.FFMPEG_PATH ? { ffmpegLocation: process.env.FFMPEG_PATH } : {}),
  };

  const child = ytdlp.exec(url, flags);
  job.kill = () => child.kill("SIGTERM");
  update(job, { status: "downloading", stage: "Connexion à la plateforme" }, true);

  child.stdout?.on("data", lineReader((line) => handleLine(job, line)));
  child.stderr?.on(
    "data",
    lineReader((line) => {
      handleLine(job, line);
      if (!line.includes(PROGRESS_MARK) && !line.includes(POSTPROCESS_MARK)) {
        stderrTail.push(line);
        if (stderrTail.length > 30) stderrTail.shift();
      }
    }),
  );

  try {
    await child;
  } catch (err) {
    if (job.status === "cancelled" || !jobs.has(job.id)) return;
    const stderr = stderrTail.join("\n") || (err as { stderr?: string }).stderr || err;
    finish(job, { status: "error", stage: "Échec", error: humanizeEngineError({ stderr }) });
    return;
  } finally {
    job.kill = null;
  }

  if (job.status === "cancelled" || !jobs.has(job.id)) return;

  // Filet de sécurité si la ligne --print n'a pas été captée : le seul fichier du dossier.
  if (!job.filePath) {
    const files = (await readdir(job.dir).catch(() => [])).filter((f) => !f.endsWith(".part"));
    if (files.length === 1) job.filePath = path.join(job.dir, files[0]);
  }

  if (!job.filePath) {
    finish(job, { status: "error", stage: "Échec", error: "Le téléchargement s'est terminé sans produire de fichier." });
    return;
  }

  const info = await stat(job.filePath).catch(() => null);
  if (!info?.isFile()) {
    finish(job, { status: "error", stage: "Échec", error: "Le fichier téléchargé est introuvable." });
    return;
  }

  finish(job, {
    status: "ready",
    stage: "Prêt",
    percent: 100,
    speed: null,
    eta: null,
    fileName: path.basename(job.filePath),
    fileSize: info.size,
  });
}

function finish(job: Job, patch: Partial<JobProgress>) {
  job.finishedAt = Date.now();
  update(job, patch, true);
}

/* ------------------------------------------------------------------ */
/* Nettoyage                                                           */
/* ------------------------------------------------------------------ */

async function sweep() {
  const now = Date.now();

  for (const job of jobs.values()) {
    const reference = job.finishedAt ?? job.createdAt;
    // Une tâche active n'expire pas tant qu'elle n'a pas dépassé 6 heures (téléchargement bloqué).
    const limit = isActive(job.status) ? 6 * 60 * 60 * 1000 : JOB_TTL_MS;
    if (now - reference > limit) {
      job.kill?.();
      await removeJob(job.id);
    }
  }

  // Dossiers orphelins laissés par un redémarrage du serveur.
  // Dossier temporaire du système, connu seulement à l'exécution : rien à tracer au build.
  const entries = await readdir(/*turbopackIgnore: true*/ TMP_ROOT, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory() || jobs.has(entry.name)) continue;
    const full = path.join(TMP_ROOT, entry.name);
    const info = await stat(full).catch(() => null);
    if (info && now - info.mtimeMs > JOB_TTL_MS) {
      await rm(full, { recursive: true, force: true }).catch(() => {});
    }
  }
}
