import "server-only";

import path from "node:path";
import type { Readable } from "node:stream";

import { safeFetch, SafeFetchError } from "@/lib/net/safe-fetch";

export const MAX_IMAGE_BYTES = 50 * 1024 * 1024;

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/pjpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/svg+xml": ".svg",
  "image/x-icon": ".ico",
  "image/vnd.microsoft.icon": ".ico",
  "image/bmp": ".bmp",
  "image/tiff": ".tif",
  "image/heic": ".heic",
  "image/heif": ".heif",
  "image/jxl": ".jxl",
};

const IMAGE_EXT = /\.(avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp|heic|heif|jxl)$/i;
const GENERIC_TYPES = new Set(["", "application/octet-stream", "binary/octet-stream", "application/binary"]);

export interface FetchedImage {
  body: Readable;
  contentType: string;
  contentLength: number | null;
  finalUrl: string;
}

/**
 * Télécharge une image en vérifiant que c'en est bien une.
 * On refuse le HTML ou le JavaScript : sinon le proxy servirait n'importe quel
 * contenu depuis l'origine locale de l'application.
 */
export async function fetchImage(url: string, referer?: string | null): Promise<FetchedImage> {
  const res = await safeFetch(url, {
    accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    referer: referer ?? undefined,
    maxBytes: MAX_IMAGE_BYTES,
    timeoutMs: 30_000,
  });

  if (res.status >= 400) {
    res.body.resume();
    throw new SafeFetchError(`Le site a refusé l'image (HTTP ${res.status}).`, 502);
  }

  let contentType = res.contentType;
  if (!contentType.startsWith("image/")) {
    const ext = path.extname(new URL(res.url).pathname).toLowerCase();
    if (GENERIC_TYPES.has(contentType) && IMAGE_EXT.test(ext)) {
      contentType = Object.entries(EXT_BY_TYPE).find(([, e]) => e === (ext === ".jpeg" ? ".jpg" : ext))?.[0] ?? "application/octet-stream";
    } else {
      res.body.resume();
      throw new SafeFetchError("Ce lien ne renvoie pas une image.", 415);
    }
  }

  return { body: res.body, contentType, contentLength: res.contentLength, finalUrl: res.url };
}

/** Nom de fichier propre à partir de l'URL, avec l'extension correspondant au vrai type. */
export function imageFileName(url: string, contentType: string): string {
  let base = "image";
  try {
    const last = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() ?? "");
    if (last) base = last;
  } catch {
    /* URL mal encodée : on garde « image » */
  }

  const knownExt = EXT_BY_TYPE[contentType];
  const currentExt = path.extname(base).toLowerCase();
  let stem = IMAGE_EXT.test(currentExt) ? base.slice(0, -currentExt.length) : base;

  // Caractères interdits par macOS, Windows ou les archives ZIP.
  stem = stem.replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").replace(/^\.+/, "").trim().slice(0, 120) || "image";
  const ext = knownExt ?? (IMAGE_EXT.test(currentExt) ? currentExt : ".img");
  return stem + ext;
}

/** Nom de fichier compatible avec tous les navigateurs (RFC 6266 + RFC 5987). */
export function contentDisposition(fileName: string, type: "attachment" | "inline" = "attachment"): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "'");
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/**
 * En-têtes de sécurité pour toute image servie depuis l'origine de l'application.
 * Un SVG peut contenir du script : la CSP « sandbox » l'empêche de s'exécuter
 * si quelqu'un ouvre directement l'URL du proxy.
 */
export const IMAGE_SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
} as const;
