"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import { Alert } from "@/components/ui/icons";
import { api, triggerSave } from "@/lib/api-client";
import type { JobProgress, MediaInfo } from "@/lib/downloader/types";
import { guessPlatform } from "@/lib/format";
import type { IncomingLink } from "@/lib/share";

import { FormatPicker } from "./FormatPicker";
import { JobPanel } from "./JobPanel";
import { MediaCard } from "./MediaCard";
import { UrlBar } from "./UrlBar";

const PLATFORMS = ["YouTube", "TikTok", "Facebook", "Instagram", "X", "Vimeo", "Threads", "Reddit"];
const TERMINAL: JobProgress["status"][] = ["ready", "error", "cancelled"];

interface ActiveJob {
  id: string;
  optionId: string;
  progress: JobProgress;
}

/** Onglet Vidéo : lien → aperçu → format → suivi → fichier. */
export function VideoDownloader({ incoming = null }: { incoming?: IncomingLink | null }) {
  const [url, setUrl] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [job, setJob] = useState<ActiveJob | null>(null);
  const [starting, setStarting] = useState(false);

  const infoAbort = useRef<AbortController | null>(null);
  const events = useRef<EventSource | null>(null);
  const savedJobs = useRef(new Set<string>());

  const closeEvents = () => {
    events.current?.close();
    events.current = null;
  };

  /** Libère le fichier côté serveur quand on passe à autre chose. */
  const discardJob = useCallback((current: ActiveJob | null) => {
    closeEvents();
    if (current) void api.cancelDownload(current.id).catch(() => {});
  }, []);

  useEffect(() => () => closeEvents(), []);

  // Lien partagé depuis une autre app : on le saisit et on lance l'analyse.
  const onIncoming = useEffectEvent((link: IncomingLink) => {
    setUrl(link.url);
    void inspect(link.url);
  });
  useEffect(() => {
    if (!incoming) return;
    // Différé d'un tick et annulé au démontage : une seule analyse, même quand le mode strict
    // de React exécute l'effet deux fois en développement.
    const timer = setTimeout(() => onIncoming(incoming), 0);
    return () => clearTimeout(timer);
  }, [incoming]);

  // Amener le résultat à l'écran : l'aperçu à son arrivée, puis le panneau de suivi.
  const resultRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const jobId = job?.id ?? null;

  useEffect(() => {
    if (info) resultRef.current?.scrollIntoView({ block: "start" });
  }, [info]);

  useEffect(() => {
    if (jobId) panelRef.current?.scrollIntoView({ block: "nearest" });
  }, [jobId]);

  async function inspect(rawUrl: string) {
    const value = rawUrl.trim();
    if (!value) return;

    infoAbort.current?.abort();
    const controller = new AbortController();
    infoAbort.current = controller;

    discardJob(job);
    setJob(null);
    setInfo(null);
    setError(null);
    setSelected(null);
    setInspecting(true);

    try {
      const result = await api.info(value, controller.signal);
      setInfo(result);
      setSelected(defaultOption(result));
    } catch (err) {
      if (controller.signal.aborted) return;
      setError((err as Error).message);
    } finally {
      if (infoAbort.current === controller) setInspecting(false);
    }
  }

  function follow(id: string, optionId: string) {
    closeEvents();
    const source = new EventSource(api.eventsUrl(id));
    events.current = source;

    source.addEventListener("progress", (event) => {
      const progress = JSON.parse((event as MessageEvent<string>).data) as JobProgress;
      setJob({ id, optionId, progress });

      if (progress.status === "ready" && !savedJobs.current.has(id)) {
        savedJobs.current.add(id);
        triggerSave(api.fileUrl(id));
      }
      // Fermer nous-mêmes : sinon EventSource se reconnecte après la fin du flux.
      if (TERMINAL.includes(progress.status)) closeEvents();
    });

    source.addEventListener("gone", () => {
      closeEvents();
      setJob((current) =>
        current && current.id === id
          ? { ...current, progress: { ...current.progress, status: "error", error: "Téléchargement introuvable ou expiré." } }
          : current,
      );
    });

    source.onerror = () => {
      // Le navigateur retente seul ; on ne signale l'échec que si la connexion est définitivement fermée.
      if (source.readyState === EventSource.CLOSED) {
        closeEvents();
        setJob((current) =>
          current && current.id === id && !TERMINAL.includes(current.progress.status)
            ? { ...current, progress: { ...current.progress, status: "error", error: "Connexion au serveur local perdue." } }
            : current,
        );
      }
    };
  }

  async function start(optionId = selected) {
    if (!info || !optionId || starting) return;
    setStarting(true);
    setError(null);
    discardJob(job);
    try {
      const { id } = await api.startDownload(info.url, optionId);
      setJob({
        id,
        optionId,
        progress: {
          id,
          status: "queued",
          percent: null,
          speed: null,
          eta: null,
          stage: "Préparation",
          parts: 0,
          fileName: null,
          fileSize: null,
          error: null,
        },
      });
      follow(id, optionId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setStarting(false);
    }
  }

  async function cancel() {
    if (!job) return;
    closeEvents();
    setJob({ ...job, progress: { ...job.progress, status: "cancelled", stage: "Annulé" } });
    await api.cancelDownload(job.id).catch(() => {});
  }

  function otherFormat() {
    discardJob(job);
    setJob(null);
  }

  const detected = guessPlatform(url);
  const running = !!job && !TERMINAL.includes(job.progress.status);
  const optionKind = job && (job.optionId === "mp3" || job.optionId === "m4a") ? "audio" : "video";

  return (
    <>
      <div className="pg-tool">
        <UrlBar
          id="yd-url"
          label="Lien de la vidéo"
          placeholder="Collez un lien YouTube, TikTok, Facebook…"
          value={url}
          busy={inspecting}
          onChange={setUrl}
          onSubmit={inspect}
        />

        <ul className="pg-platforms rise" style={{ "--i": 3 } as React.CSSProperties} aria-label="Plateformes prises en charge">
          {PLATFORMS.map((name) => (
            <li key={name} className={`tag${detected === name ? " on" : ""}`}>
              {name}
            </li>
          ))}
        </ul>

        {error && (
          <div className="pg-alert rise" role="alert">
            <Alert />
            <span>{error}</span>
          </div>
        )}
      </div>

      {info && (
        <div className="pg-result" ref={resultRef}>
          <MediaCard info={info} />

          <div ref={panelRef}>
            {job ? (
              <JobPanel
                job={job.progress}
                kind={optionKind}
                fileUrl={job.progress.status === "ready" ? api.fileUrl(job.id) : null}
                onCancel={cancel}
                onRetry={() => start(job.optionId)}
                onOtherFormat={otherFormat}
              />
            ) : (
              <FormatPicker
                options={info.options}
                selected={selected}
                disabled={starting || running}
                onSelect={setSelected}
                onStart={() => start()}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Qualité présélectionnée : la meilleure en H.264 (1080p au plus), lisible partout,
 * y compris QuickTime et Photos. Au-delà, YouTube ne fournit que du VP9/AV1,
 * que macOS ne lit pas nativement : on ne le choisit pas à la place de l'utilisateur.
 */
function defaultOption(info: MediaInfo): string | null {
  const video = info.options.filter((o) => o.kind === "video");
  const compatible = video.find((o) => {
    const res = Number(/^v(\d+)$/.exec(o.id)?.[1]);
    return Number.isFinite(res) && res <= 1080;
  });
  return (compatible ?? video[video.length - 1] ?? info.options[0])?.id ?? null;
}
