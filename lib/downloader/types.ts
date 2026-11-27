/**
 * Types partagés entre les route handlers et l'interface.
 * Ce fichier ne doit rien importer côté serveur : il est aussi utilisé par le client.
 */

export type OptionKind = "video" | "audio";

export interface DownloadOption {
  /** Identifiant stable, renvoyé tel quel à /api/download (ex. "v1080", "mp3"). */
  id: string;
  kind: OptionKind;
  label: string;
  /** Détail affiché sous le libellé (codec, conteneur…). */
  hint: string;
  /** Taille estimée en octets, quand la plateforme la fournit. */
  approxSize: number | null;
}

export interface MediaInfo {
  url: string;
  title: string;
  thumbnail: string | null;
  durationSeconds: number | null;
  uploader: string | null;
  /** Nom de l'extracteur yt-dlp (« Youtube », « TikTok », « facebook »…). */
  platform: string;
  options: DownloadOption[];
}

export type JobStatus =
  | "queued"
  | "downloading"
  | "processing"
  | "ready"
  | "error"
  | "cancelled";

export interface JobProgress {
  id: string;
  status: JobStatus;
  /** 0 → 100. Null tant que la taille totale est inconnue. */
  percent: number | null;
  /** Octets par seconde. */
  speed: number | null;
  /** Secondes restantes estimées. */
  eta: number | null;
  /** Étape courante lisible : « Vidéo », « Audio », « Fusion »… */
  stage: string;
  /** Nombre de flux téléchargés : 2 quand l'image et le son ont été fusionnés. */
  parts: number;
  fileName: string | null;
  fileSize: number | null;
  error: string | null;
}

export interface ApiError {
  error: string;
}
