import "server-only";

import youtubedl, { update } from "youtube-dl-exec";

/**
 * Point d'accès unique au moteur yt-dlp.
 *
 * Par défaut, on utilise le binaire installé par `npm install` dans
 * node_modules/youtube-dl-exec/bin. YTDLP_PATH permet d'en pointer un autre
 * (binaire système, image Docker…) sans toucher au code.
 */

// `constants` existe à l'exécution mais n'est pas déclaré dans les types du paquet.
const { constants } = youtubedl as typeof youtubedl & { constants: { YOUTUBE_DL_PATH: string } };

export const enginePath = process.env.YTDLP_PATH || constants.YOUTUBE_DL_PATH;

export const ytdlp = youtubedl.create(enginePath);

/** Options appliquées à chaque appel. */
export const baseFlags = {
  noWarnings: true,
  noPlaylist: true,
  // Un lien isolé ne doit jamais déclencher le téléchargement d'une chaîne entière.
  playlistItems: "1",
  // YouTube exige un moteur JavaScript pour ses protections : on réutilise le Node
  // qui fait tourner Next, plutôt que d'installer Deno.
  jsRuntimes: `node:${process.execPath}`,
} as const;

export async function getEngineVersion(): Promise<string> {
  const result = await ytdlp.exec("", { version: true }, { timeout: 15_000 });
  return String(result.stdout).trim();
}

export async function updateEngine(): Promise<string> {
  const result = await update(enginePath);
  return String(result.stdout).trim();
}

/**
 * Transforme la sortie d'erreur brute de yt-dlp en message compréhensible.
 * On garde le message d'origine en dernier recours : il reste plus utile qu'un texte vague.
 */
export function humanizeEngineError(raw: unknown): string {
  // Processus arrêté par le délai maximal (tinyspawn : killed + signal, sortie d'erreur vide).
  if (typeof raw === "object" && raw !== null && ("killed" in raw || "signalCode" in raw)) {
    const { killed, signalCode } = raw as { killed?: boolean; signalCode?: string | null };
    if (killed || signalCode) {
      return "La plateforme a mis trop de temps à répondre. Réessayez dans un instant.";
    }
  }

  const text =
    typeof raw === "object" && raw !== null && "stderr" in raw
      ? String((raw as { stderr: unknown }).stderr)
      : raw instanceof Error
        ? raw.message
        : String(raw);

  const line =
    text
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.startsWith("ERROR:")) ?? text.trim();

  const rules: Array<[RegExp, string]> = [
    [/Unsupported URL/i, "Ce lien n'est pas pris en charge."],
    [/Private video|This video is private/i, "Cette vidéo est privée."],
    [/login|log in|sign in to confirm|cookies/i, "La plateforme demande une connexion pour ce contenu."],
    [/not available in your country|geo.?restrict/i, "Ce contenu n'est pas disponible dans votre pays."],
    [/Video unavailable|has been removed|does not exist|404/i, "Cette vidéo est introuvable ou a été supprimée."],
    [/HTTP Error 429|Too Many Requests/i, "La plateforme limite les requêtes. Réessayez dans quelques minutes."],
    [/Requested format is not available/i, "Ce format n'est plus proposé pour cette vidéo."],
    [/ffmpeg|ffprobe/i, "ffmpeg est introuvable : il est nécessaire pour fusionner l'audio et la vidéo."],
    [/timed out|ETIMEDOUT|ENOTFOUND|Unable to download webpage/i, "Impossible de joindre la plateforme. Vérifiez votre connexion."],
  ];

  for (const [pattern, message] of rules) {
    if (pattern.test(line)) return message;
  }
  return line.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/, "").slice(0, 300) || "Erreur inconnue du moteur.";
}
