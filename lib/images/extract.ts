import "server-only";

import { parse, type HTMLElement } from "node-html-parser";

import type { FoundImage, ImageSource } from "./types";

/**
 * Recherche de toutes les images référencées par une page HTML.
 *
 * Limite assumée : on lit le HTML tel que le serveur l'envoie. Les images ajoutées
 * ensuite par JavaScript (défilement infini, applications React côté client) ne
 * sont pas visibles. On compense en lisant les attributs de chargement différé.
 */

export const MAX_IMAGES = 1000;

const IMAGE_EXT = /\.(avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp|heic|heif|jxl)(?:[?#]|$)/i;

const LAZY_ATTRS = [
  "data-src",
  "data-lazy-src",
  "data-original",
  "data-lazy",
  "data-url",
  "data-full",
  "data-fullsrc",
  "data-large",
  "data-hi-res-src",
  "data-zoom-image",
  "data-image",
  "data-bg",
  "data-background",
  "data-background-image",
];

const LAZY_SRCSET_ATTRS = ["data-srcset", "data-lazy-srcset"];

/**
 * Attributs que la passe générique ignore : soit déjà traités par une passe dédiée,
 * soit connus pour désigner des pages et non des fichiers (RDFa de Wikipédia : resource, about).
 */
const HANDLED_ATTRS = new Set(["srcset", "sizes", "style", "imagesrcset", "resource", "about", ...LAZY_SRCSET_ATTRS]);

/** Attributs traités par une passe dédiée pour certaines balises seulement (src d'un <img>, href d'un <a>…). */
const HANDLED_BY_TAG: Record<string, Set<string>> = {
  IMG: new Set(["src", ...LAZY_ATTRS]),
  SOURCE: new Set(["src"]),
  INPUT: new Set(["src"]),
  SCRIPT: new Set(["src"]),
  IFRAME: new Set(["src"]),
  EMBED: new Set(["src"]),
  AUDIO: new Set(["src"]),
  VIDEO: new Set(["src", "poster"]),
  A: new Set(["href"]),
  LINK: new Set(["href"]),
  META: new Set(["content"]),
};

const META_IMAGE_KEYS = new Set([
  "og:image",
  "og:image:url",
  "og:image:secure_url",
  "twitter:image",
  "twitter:image:src",
  "thumbnail",
  "msapplication-tileimage",
]);

/** Choisit la plus grande variante d'un srcset (« a.jpg 480w, b.jpg 1200w » ou « 1x, 2x »). */
function largestFromSrcset(srcset: string): string | null {
  let best: { url: string; score: number } | null = null;
  // Les URL peuvent contenir des virgules ; on découpe sur « , » suivi d'un espace ou en fin de descripteur.
  for (const part of srcset.split(/,\s+(?=\S)/)) {
    const [url, descriptor = "1x"] = part.trim().split(/\s+/);
    if (!url) continue;
    const value = parseFloat(descriptor);
    const score = descriptor.endsWith("w") ? value : descriptor.endsWith("x") ? value * 1000 : 0;
    if (!best || score > best.score) best = { url, score };
  }
  return best?.url ?? null;
}

function cssUrls(css: string): string[] {
  const urls: string[] = [];
  const pattern = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
  for (let m = pattern.exec(css); m; m = pattern.exec(css)) {
    if (m[2]) urls.push(m[2]);
  }
  return urls;
}

export function extractImages(html: string, pageUrl: string): { title: string | null; images: FoundImage[]; truncated: boolean } {
  const root = parse(html, { comment: false, blockTextElements: { script: false, noscript: true, style: true, pre: true } });

  const baseHref = root.querySelector("base[href]")?.getAttribute("href");
  let base: URL;
  try {
    base = new URL(baseHref ?? pageUrl, pageUrl);
  } catch {
    base = new URL(pageUrl);
  }

  const seen = new Map<string, FoundImage>();
  let truncated = false;

  /** Ajoute une image ; renvoie false si la valeur n'est pas une URL d'image exploitable. */
  const add = (raw: string | null | undefined, source: ImageSource, alt?: string | null): boolean => {
    if (!raw) return false;
    const value = raw.trim().replace(/&amp;/g, "&");
    // Les images intégrées (data:) et les blobs ne sont pas des fichiers téléchargeables à part.
    if (!value || value.startsWith("data:") || value.startsWith("blob:") || value.startsWith("javascript:") || value === "#") {
      return false;
    }

    let url: string;
    try {
      const resolved = new URL(value, base);
      if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return false;
      resolved.hash = "";
      url = resolved.toString();
    } catch {
      return false;
    }

    if (seen.has(url)) {
      const existing = seen.get(url)!;
      if (!existing.alt && alt) existing.alt = alt;
      return true;
    }
    if (seen.size >= MAX_IMAGES) {
      truncated = true;
      return true;
    }
    seen.set(url, { url, alt: alt?.trim() || null, source });
    return true;
  };

  /** Ajoute la première variante valide : une seule entrée par image, la meilleure. */
  const addBest = (candidates: Array<[string | null | undefined, ImageSource]>, alt?: string | null) => {
    for (const [value, source] of candidates) if (add(value, source, alt)) return;
  };

  const altOf = (el: HTMLElement) => el.getAttribute("alt") ?? el.getAttribute("title") ?? null;

  // 1. Balises <img> : une seule entrée par image, la plus grande variante disponible.
  //    Ordre : srcset, srcset différé, attributs différés (le src est souvent un pixel d'attente), src.
  for (const img of root.querySelectorAll("img")) {
    const srcsets = [img.getAttribute("srcset"), ...LAZY_SRCSET_ATTRS.map((a) => img.getAttribute(a))];
    addBest(
      [
        ...srcsets.map((s, i): [string | null, ImageSource] => [s ? largestFromSrcset(s) : null, i === 0 ? "srcset" : "lazy"]),
        ...LAZY_ATTRS.map((a): [string | undefined, ImageSource] => [img.getAttribute(a), "lazy"]),
        [img.getAttribute("src"), "img"],
      ],
      altOf(img),
    );
  }

  // 2. <picture><source srcset> : la plus grande variante de chaque source (formats différents).
  for (const source of root.querySelectorAll("picture source, source[srcset]")) {
    const srcset = source.getAttribute("srcset") ?? source.getAttribute("data-srcset");
    if (srcset) add(largestFromSrcset(srcset), "picture");
  }

  // 3. Attributs de chargement différé posés ailleurs que sur <img> (div, a, figure…).
  for (const attr of LAZY_ATTRS) {
    for (const el of root.querySelectorAll(`[${attr}]`)) {
      if (el.tagName === "IMG") continue;
      const value = el.getAttribute(attr);
      if (value && (IMAGE_EXT.test(value) || attr.includes("bg") || attr.includes("background") || attr.includes("image"))) {
        add(value, "lazy", altOf(el));
      }
    }
  }

  // 4. Images de partage (Open Graph, Twitter) et icônes du site.
  for (const meta of root.querySelectorAll("meta")) {
    const key = (meta.getAttribute("property") ?? meta.getAttribute("name") ?? meta.getAttribute("itemprop") ?? "").toLowerCase();
    if (META_IMAGE_KEYS.has(key) || key === "image") add(meta.getAttribute("content"), "meta");
  }
  for (const link of root.querySelectorAll("link[href]")) {
    const rel = (link.getAttribute("rel") ?? "").toLowerCase();
    if (rel.includes("icon") || rel === "image_src" || rel.includes("apple-touch")) add(link.getAttribute("href"), "icon");
    if (rel === "preload" && link.getAttribute("as") === "image") {
      const srcset = link.getAttribute("imagesrcset");
      add(srcset ? largestFromSrcset(srcset) : link.getAttribute("href"), "img");
    }
  }

  // 5. Arrière-plans CSS : attributs style et blocs <style>.
  for (const el of root.querySelectorAll("[style]")) {
    for (const url of cssUrls(el.getAttribute("style") ?? "")) add(url, "css", altOf(el));
  }
  for (const style of root.querySelectorAll("style")) {
    for (const url of cssUrls(style.textContent)) add(url, "css");
  }

  // 6. <svg><image href>, <input type=image>, <video poster>.
  for (const el of root.querySelectorAll("image")) add(el.getAttribute("href") ?? el.getAttribute("xlink:href"), "img");
  for (const el of root.querySelectorAll("input[type=image]")) add(el.getAttribute("src"), "img", altOf(el));
  for (const el of root.querySelectorAll("video[poster]")) add(el.getAttribute("poster"), "img");

  // 7. Liens qui pointent directement vers un fichier image (galeries, « voir en grand »).
  for (const a of root.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href") ?? "";
    if (IMAGE_EXT.test(href)) add(href, "link", a.getAttribute("title") ?? a.querySelector("img")?.getAttribute("alt") ?? null);
  }

  // 8. N'importe quel attribut de n'importe quelle balise qui contient une URL d'image.
  //    Couvre les composants maison (<pk-badge src>, <x-image url>…) des sites modernes.
  for (const el of root.querySelectorAll("*")) {
    const handledHere = HANDLED_BY_TAG[el.tagName];
    for (const [name, raw] of Object.entries(el.attributes)) {
      const key = name.toLowerCase();
      if (HANDLED_ATTRS.has(key) || handledHere?.has(key)) continue;
      const value = raw?.trim();
      // Une valeur avec des espaces est une liste (srcset, sizes…), pas une URL.
      if (!value || value.length > 2048 || /\s/.test(value)) continue;
      if (IMAGE_EXT.test(value)) add(value, "attr", altOf(el));
    }
  }

  // 9. URL d'images écrites en clair ailleurs : données JSON intégrées, scripts, CSS inline.
  //    Beaucoup de sites livrent leurs images dans un état JSON que le JavaScript affiche ensuite.
  const text = html
    .replace(/&quot;/g, '"')
    .replace(/&#x2F;|&#47;/gi, "/")
    .replace(/\\u002F/gi, "/")
    .replace(/\\\//g, "/");
  const looseUrl = /https?:\/\/[^\s"'<>()\\]+?\.(?:avif|bmp|gif|jpe?g|png|svg|tiff?|webp|heic|heif|jxl)(?:\?[^\s"'<>()\\]*)?(?=[\s"'<>()\\,;]|$)/gi;
  for (const match of text.matchAll(looseUrl)) add(match[0], "text");

  const title =
    root.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ||
    root.querySelector("title")?.textContent.trim() ||
    null;

  return { title, images: [...seen.values()], truncated };
}
