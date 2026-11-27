import "server-only";

import { baseFlags, humanizeEngineError, ytdlp } from "./engine";
import { buildOptions, type RawInfo } from "./formats";
import type { MediaInfo } from "./types";

// YouTube fait résoudre des défis JavaScript au moteur : sur une machine modeste, comptez jusqu'à une minute.
const INFO_TIMEOUT_MS = 90_000;

export type InfoResult = { ok: true; info: MediaInfo } | { ok: false; error: string };

/** Lit les métadonnées d'un lien sans rien télécharger. */
export async function getMediaInfo(url: string): Promise<InfoResult> {
  let raw: RawInfo;
  try {
    const output = await ytdlp(url, { ...baseFlags, dumpSingleJson: true }, { timeout: INFO_TIMEOUT_MS });
    if (typeof output !== "object" || output === null) {
      return { ok: false, error: "Réponse inattendue du moteur." };
    }
    raw = output as unknown as RawInfo;
  } catch (err) {
    const details = err as { exitCode?: number | null; signalCode?: string | null; stderr?: string };
    console.error("[info] échec yt-dlp", {
      exitCode: details.exitCode,
      signal: details.signalCode,
      stderr: String(details.stderr ?? "").slice(-800),
    });
    return { ok: false, error: humanizeEngineError(err) };
  }

  // Un lien de playlist renvoie une liste : on ne garde que le premier élément.
  const item = raw._type === "playlist" && raw.entries?.length ? raw.entries[0] : raw;

  return {
    ok: true,
    info: {
      url: item.webpage_url ?? url,
      title: item.title?.trim() || "Sans titre",
      thumbnail: item.thumbnail ?? null,
      durationSeconds: item.duration ?? null,
      uploader: item.uploader ?? item.channel ?? null,
      platform: item.extractor_key ?? item.extractor ?? "Web",
      options: buildOptions(item),
    },
  };
}
