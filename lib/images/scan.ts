import "server-only";

import { readAll, safeFetch, SafeFetchError } from "@/lib/net/safe-fetch";

import { extractImages } from "./extract";
import type { FoundImage, ScanResult } from "./types";

const MAX_HTML_BYTES = 8 * 1024 * 1024;

export type ScanOutcome = { ok: true; result: ScanResult } | { ok: false; error: string; status: number };

/** Lit le jeu de caractères annoncé (en-tête HTTP, puis balise meta), UTF-8 par défaut. */
function decodeHtml(bytes: Buffer, contentTypeHeader: string): string {
  const fromHeader = /charset=([\w-]+)/i.exec(contentTypeHeader)?.[1];
  const head = bytes.subarray(0, 4096).toString("latin1");
  const fromMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  const label = (fromHeader ?? fromMeta ?? "utf-8").toLowerCase();
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

export async function scanUrl(url: string): Promise<ScanOutcome> {
  let res;
  try {
    res = await safeFetch(url, {
      accept: "text/html,application/xhtml+xml,image/avif,image/webp,image/*;q=0.9,*/*;q=0.8",
      maxBytes: MAX_HTML_BYTES,
      timeoutMs: 25_000,
    });
  } catch (err) {
    const e = err instanceof SafeFetchError ? err : new SafeFetchError("Impossible de joindre ce site.");
    return { ok: false, error: e.message, status: e.status };
  }

  if (res.status >= 400) {
    res.body.resume();
    const hint = res.status === 403 || res.status === 401 ? " Le site bloque peut-être les accès automatiques." : "";
    return { ok: false, error: `Le site a répondu avec une erreur (HTTP ${res.status}).${hint}`, status: 502 };
  }

  // Cas 1 : le lien pointe directement vers une image.
  if (res.contentType.startsWith("image/")) {
    res.body.destroy();
    let name: string | null = null;
    try {
      name = decodeURIComponent(new URL(res.url).pathname.split("/").pop() ?? "") || null;
    } catch {
      name = null;
    }
    return {
      ok: true,
      result: {
        pageUrl: res.url,
        kind: "image",
        title: name,
        images: [{ url: res.url, alt: name, source: "direct" }],
        truncated: false,
      },
    };
  }

  // Cas 2 : une page web.
  const isHtml = res.contentType === "" || res.contentType.includes("html") || res.contentType.startsWith("text/");
  if (!isHtml) {
    res.body.destroy();
    return { ok: false, error: "Ce lien n'est ni une page web ni une image.", status: 415 };
  }

  let html: string;
  try {
    html = decodeHtml(await readAll(res.body), String(res.headers["content-type"] ?? ""));
  } catch (err) {
    const message = err instanceof SafeFetchError ? err.message : "La page n'a pas pu être lue entièrement.";
    return { ok: false, error: message, status: 502 };
  }

  const { title, images, truncated } = extractImages(html, res.url);
  const verified = await dropNonImageLinks(images, res.url);
  return { ok: true, result: { pageUrl: res.url, kind: "page", title, images: verified, truncated } };
}

const LINK_CHECK_LIMIT = 300;
const LINK_CHECK_CONCURRENCY = 10;

/** Sources où une URL qui finit par .jpg peut quand même désigner une page et non un fichier. */
const UNCERTAIN_SOURCES = new Set<FoundImage["source"]>(["link", "attr", "text"]);

/**
 * Un lien <a href="…/Fichier:photo.jpg"> finit souvent par .jpg mais mène à une page HTML
 * (Wikipédia, galeries). On vérifie ces candidats incertains en lisant l'en-tête de la réponse :
 * on écarte ceux qui annoncent clairement autre chose qu'une image, on garde les autres.
 */
async function dropNonImageLinks(images: FoundImage[], referer: string): Promise<FoundImage[]> {
  const links = images.filter((i) => UNCERTAIN_SOURCES.has(i.source)).slice(0, LINK_CHECK_LIMIT);
  if (links.length === 0) return images;

  const rejected = new Set<string>();
  let index = 0;
  const worker = async () => {
    while (index < links.length) {
      const image = links[index++];
      try {
        // Seuls le statut et l'en-tête Content-Type comptent : le corps est abandonné aussitôt.
        const res = await safeFetch(image.url, { accept: "image/*,*/*;q=0.5", referer, timeoutMs: 6_000 });
        res.body.destroy();
        const type = res.contentType;
        if (res.status >= 400 || type.includes("html") || type.startsWith("text/") || type.includes("json")) {
          rejected.add(image.url);
        }
      } catch {
        // Erreur réseau ou délai : on laisse le doute à l'image, la galerie la masquera si elle ne charge pas.
      }
    }
  };
  await Promise.all(Array.from({ length: LINK_CHECK_CONCURRENCY }, worker));

  return rejected.size === 0 ? images : images.filter((i) => !rejected.has(i.url));
}
