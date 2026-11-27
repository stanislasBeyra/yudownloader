import type { DownloadOption } from "./types";

/**
 * Conversion entre le JSON brut de yt-dlp et les quelques choix simples proposés
 * à l'utilisateur. On ne montre jamais les dizaines de formats techniques : on
 * propose des qualités, et yt-dlp choisit le meilleur flux correspondant.
 */

interface RawFormat {
  format_id?: string;
  vcodec?: string | null;
  acodec?: string | null;
  width?: number | null;
  height?: number | null;
  filesize?: number | null;
  filesize_approx?: number | null;
  tbr?: number | null;
}

export interface RawInfo {
  title?: string;
  thumbnail?: string | null;
  duration?: number | null;
  uploader?: string | null;
  channel?: string | null;
  extractor_key?: string;
  extractor?: string;
  webpage_url?: string;
  formats?: RawFormat[];
  _type?: string;
  entries?: RawInfo[];
}

const QUALITY_LADDER = [2160, 1440, 1080, 720, 480, 360, 240, 144];

const hasVideo = (f: RawFormat) => !!f.vcodec && f.vcodec !== "none";
const hasAudio = (f: RawFormat) => !!f.acodec && f.acodec !== "none";
const sizeOf = (f: RawFormat) => f.filesize ?? f.filesize_approx ?? null;

/** Même définition que yt-dlp : la résolution est la plus petite dimension (gère les vidéos verticales). */
function shortSide(f: RawFormat): number | null {
  if (f.width && f.height) return Math.min(f.width, f.height);
  return f.height ?? null;
}

/** Ramène une résolution exotique (1024, 576…) au palier standard le plus proche par le bas. */
function toLadder(res: number): number {
  return QUALITY_LADDER.find((step) => res >= step * 0.95) ?? res;
}

/**
 * Plafond réel d'un palier : tout ce qui est classé dans ce palier par toLadder,
 * soit jusqu'au seuil du palier supérieur (ex. 720p accepte jusqu'à 1025, donc le 1024 de TikTok).
 */
function resolutionCap(step: number): number {
  const index = QUALITY_LADDER.indexOf(step);
  if (index <= 0) return 4320;
  return Math.ceil(QUALITY_LADDER[index - 1] * 0.95) - 1;
}

function qualityLabel(res: number): string {
  if (res >= 2160) return "4K";
  if (res >= 1440) return "1440p";
  return `${res}p`;
}

function bestAudioSize(formats: RawFormat[]): number | null {
  const audio = formats
    .filter((f) => hasAudio(f) && !hasVideo(f))
    .sort((a, b) => (b.tbr ?? 0) - (a.tbr ?? 0))[0];
  return audio ? sizeOf(audio) : null;
}

export function buildOptions(info: RawInfo): DownloadOption[] {
  const formats = info.formats ?? [];
  const audioSize = bestAudioSize(formats);
  const options: DownloadOption[] = [];

  // Pour chaque palier : la plus haute résolution réelle et la taille du plus gros flux.
  const byStep = new Map<number, { maxRes: number; size: number | null }>();
  for (const f of formats) {
    if (!hasVideo(f)) continue;
    const res = shortSide(f);
    if (!res) continue;
    const step = toLadder(res);
    const size = sizeOf(f);
    const current = byStep.get(step);
    byStep.set(step, {
      maxRes: Math.max(current?.maxRes ?? 0, res),
      size: current && (current.size ?? 0) >= (size ?? 0) ? current.size : size,
    });
  }

  const steps = [...byStep.keys()].sort((a, b) => b - a);
  for (const step of steps) {
    const { maxRes, size: videoSize } = byStep.get(step)!;
    options.push({
      id: `v${step}`,
      kind: "video",
      label: qualityLabel(maxRes),
      hint: step > 1080 ? "VP9/AV1 · VLC ou Chrome, pas QuickTime" : "MP4 · H.264, lisible partout",
      approxSize: videoSize !== null ? videoSize + (audioSize ?? 0) : null,
    });
  }

  // Certaines plateformes ne décrivent ni codecs ni résolutions : on propose « la meilleure ».
  const audioOnly = formats.length > 0 && formats.every((f) => hasAudio(f) && !hasVideo(f));
  if (steps.length === 0 && !audioOnly) {
    options.push({ id: "vbest", kind: "video", label: "Meilleure qualité", hint: "MP4", approxSize: null });
  }

  options.push(
    { id: "mp3", kind: "audio", label: "MP3", hint: "Audio · meilleure qualité", approxSize: null },
    { id: "m4a", kind: "audio", label: "M4A", hint: "Audio d'origine, sans réencodage", approxSize: audioSize },
  );

  return options;
}

export type EngineFlags = Record<string, string | boolean>;

/** Traduit un identifiant d'option en options yt-dlp. Renvoie null si l'identifiant est inconnu. */
export function flagsForOption(optionId: string): EngineFlags | null {
  if (optionId === "mp3") {
    return { format: "ba/b", extractAudio: true, audioFormat: "mp3", audioQuality: "0" };
  }
  if (optionId === "m4a") {
    return { format: "ba[ext=m4a]/ba/b", extractAudio: true, audioFormat: "m4a" };
  }

  const video = { format: "bv*+ba/b", mergeOutputFormat: "mp4" };
  if (optionId === "vbest") {
    return { ...video, formatSort: "vcodec:h264,acodec:aac" };
  }

  const match = /^v(\d{3,4})$/.exec(optionId);
  if (match) {
    const step = Number(match[1]);
    if (!QUALITY_LADDER.includes(step)) return null;
    return { ...video, formatSort: `res:${resolutionCap(step)},vcodec:h264,acodec:aac` };
  }
  return null;
}
