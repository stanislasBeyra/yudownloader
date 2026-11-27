/** Formatage pour l'affichage, en français. */

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) return "";
  const units = ["o", "Ko", "Mo", "Go"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value >= 100 || unit === 0 ? 0 : 1;
  return `${value.toLocaleString("fr-FR", { maximumFractionDigits: digits })} ${units[unit]}`;
}

export function formatSpeed(bytesPerSecond: number | null): string {
  const size = formatBytes(bytesPerSecond);
  return size ? `${size}/s` : "";
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return "";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "";
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Noms lisibles des extracteurs yt-dlp les plus courants. */
const PLATFORM_NAMES: Record<string, string> = {
  youtube: "YouTube",
  youtubetab: "YouTube",
  tiktok: "TikTok",
  facebook: "Facebook",
  instagram: "Instagram",
  twitter: "X",
  vimeo: "Vimeo",
  dailymotion: "Dailymotion",
  reddit: "Reddit",
  twitch: "Twitch",
  twitchclips: "Twitch",
  soundcloud: "SoundCloud",
  pinterest: "Pinterest",
  threads: "Threads",
  generic: "Web",
};

export function platformName(extractor: string): string {
  const key = extractor.toLowerCase().replace(/[^a-z]/g, "");
  return PLATFORM_NAMES[key] ?? extractor;
}

/** Plateforme devinée depuis le lien, avant même d'interroger le serveur. */
export function guessPlatform(rawUrl: string): string | null {
  let host: string;
  try {
    host = new URL(rawUrl.trim()).hostname.toLowerCase().replace(/^www\.|^m\./, "");
  } catch {
    return null;
  }
  if (host === "youtu.be" || host.endsWith("youtube.com")) return "YouTube";
  if (host.endsWith("tiktok.com")) return "TikTok";
  if (host.endsWith("facebook.com") || host === "fb.watch") return "Facebook";
  if (host.endsWith("instagram.com")) return "Instagram";
  if (host === "x.com" || host.endsWith("twitter.com")) return "X";
  if (host.endsWith("vimeo.com")) return "Vimeo";
  if (host.endsWith("threads.net") || host.endsWith("threads.com")) return "Threads";
  if (host.endsWith("reddit.com")) return "Reddit";
  return null;
}
