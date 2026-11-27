import { guessPlatform } from "./format";

/**
 * Liens reçus par le partage du téléphone (manifeste : share_target, Android).
 * Les apps envoient le lien tantôt dans « url », tantôt au milieu d'un texte
 * (« Regarde ça https://youtu.be/… »), d'où l'extraction de la première URL.
 */

export interface IncomingLink {
  url: string;
  /** Change à chaque partage, pour relancer l'analyse même si l'URL est identique. */
  id: number;
}

const URL_IN_TEXT = /https?:\/\/[^\s<>"']+/i;
const IMAGE_EXT = /\.(avif|bmp|gif|jpe?g|png|svg|webp|heic)(?:[?#]|$)/i;

export function extractSharedUrl(params: URLSearchParams): string | null {
  for (const key of ["url", "text", "title"]) {
    const match = URL_IN_TEXT.exec(params.get(key) ?? "");
    if (match) return match[0].replace(/[).,;!?]+$/, "");
  }
  return null;
}

/** Onglet le plus probable : Vidéo pour les plateformes vidéo connues ou inconnues sans indice, Image pour une image ou une page. */
export function tabForSharedUrl(url: string): "video" | "image" {
  if (IMAGE_EXT.test(url)) return "image";
  return guessPlatform(url) ? "video" : "image";
}
