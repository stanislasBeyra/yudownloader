"use client";

import { Alert, ArrowDown, Check, Close, Refresh } from "@/components/ui/icons";
import type { JobProgress } from "@/lib/downloader/types";
import { formatBytes, formatEta, formatSpeed } from "@/lib/format";

interface JobPanelProps {
  job: JobProgress;
  kind: "video" | "audio";
  fileUrl: string | null;
  onCancel: () => void;
  onRetry: () => void;
  onOtherFormat: () => void;
}

/** Étapes affichées, dans l'ordre. Une vidéo HD passe par toutes ; un MP3 par Audio puis Conversion. */
function stepsFor(kind: "video" | "audio", job: JobProgress): string[] {
  if (kind === "audio") return ["Audio", "Conversion audio", "Prêt"];
  if (job.parts >= 2 || job.stage === "Audio" || job.stage.startsWith("Fusion")) {
    return ["Vidéo", "Audio", "Fusion audio et vidéo", "Prêt"];
  }
  return ["Vidéo", "Finalisation", "Prêt"];
}

export function JobPanel({ job, kind, fileUrl, onCancel, onRetry, onOtherFormat }: JobPanelProps) {
  const running = job.status === "queued" || job.status === "downloading" || job.status === "processing";
  const steps = stepsFor(kind, job);
  const currentIndex = job.status === "ready" ? steps.length - 1 : steps.indexOf(job.stage);
  const determinate = job.status === "downloading" && job.percent !== null;

  const stats = [
    job.speed ? formatSpeed(job.speed) : "",
    job.eta ? `${formatEta(job.eta)} restantes` : "",
  ].filter(Boolean);

  return (
    <section className="pg-job glass rise" aria-labelledby="yd-job-title" aria-busy={running}>
      <div className="pg-job-head">
        <div>
          <p id="yd-job-title" className="label">
            {job.status === "ready" && "Terminé"}
            {job.status === "error" && "Échec"}
            {job.status === "cancelled" && "Annulé"}
            {running && job.stage}
          </p>
          <p className="pg-percent" aria-hidden={!determinate}>
            {job.status === "ready" ? (
              <Check size={44} />
            ) : job.status === "error" ? (
              <Alert size={44} />
            ) : determinate ? (
              `${Math.floor(job.percent!)} %`
            ) : (
              "…"
            )}
          </p>
        </div>
        {running && (
          <button type="button" className="btn btn-glass btn-sm" onClick={onCancel}>
            Annuler
            <span className="ar">
              <Close />
            </span>
          </button>
        )}
      </div>

      {(running || job.status === "ready") && (
        <div
          className="pg-track"
          role="progressbar"
          aria-label="Progression du téléchargement"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={determinate ? Math.floor(job.percent!) : job.status === "ready" ? 100 : undefined}
        >
          <div
            className={`pg-fill${running && !determinate ? " pg-indeterminate" : ""}`}
            style={determinate ? { transform: `scaleX(${job.percent! / 100})` } : undefined}
          />
        </div>
      )}

      {job.status !== "error" && job.status !== "cancelled" && (
        <ol className="pg-steps" aria-label="Étapes">
          {steps.map((step, i) => (
            <li
              key={step}
              className={`pg-step${i < currentIndex ? " done" : ""}${i === currentIndex ? " now" : ""}`}
              aria-current={i === currentIndex ? "step" : undefined}
            >
              {step}
            </li>
          ))}
        </ol>
      )}

      {running && stats.length > 0 && (
        <div className="pg-stats" aria-live="off">
          {stats.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
      )}

      {job.status === "ready" && (
        <>
          <p className="pg-file">
            {job.fileName} {job.fileSize ? `· ${formatBytes(job.fileSize)}` : ""}
            <br />
            Le fichier part dans le dossier Téléchargements de votre navigateur.
          </p>
          <div className="pg-job-actions">
            {fileUrl && (
              <a className="btn btn-solid" href={fileUrl} download>
                Enregistrer à nouveau
                <span className="ar">
                  <ArrowDown />
                </span>
              </a>
            )}
            <button type="button" className="btn btn-glass" onClick={onOtherFormat}>
              Autre format
              <span className="ar">
                <Refresh />
              </span>
            </button>
          </div>
        </>
      )}

      {job.status === "error" && (
        <>
          <p className="pg-file" role="alert">
            {job.error ?? "Le téléchargement a échoué."}
          </p>
          <div className="pg-job-actions">
            <button type="button" className="btn btn-solid" onClick={onRetry}>
              Réessayer
              <span className="ar">
                <Refresh />
              </span>
            </button>
            <button type="button" className="btn btn-glass" onClick={onOtherFormat}>
              Autre format
              <span className="ar">
                <ArrowDown />
              </span>
            </button>
          </div>
        </>
      )}

      {job.status === "cancelled" && (
        <div className="pg-job-actions">
          <button type="button" className="btn btn-glass" onClick={onOtherFormat}>
            Choisir un format
            <span className="ar">
              <ArrowDown />
            </span>
          </button>
        </div>
      )}
    </section>
  );
}
