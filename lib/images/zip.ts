import "server-only";

import { Zip, ZipPassThrough } from "fflate";

import { readAll, SafeFetchError } from "@/lib/net/safe-fetch";

import type { Bundle } from "./bundles";
import { fetchImage, imageFileName } from "./fetch-image";

const CONCURRENCY = 4;
/** Plafond de l'archive : au-delà, les images restantes sont listées dans _erreurs.txt. */
const MAX_TOTAL_BYTES = 2 * 1024 * 1024 * 1024;

type Fetched = { ok: true; name: string; data: Uint8Array } | { ok: false; url: string; reason: string };

/** Évite deux fichiers du même nom dans l'archive : photo.jpg, photo-2.jpg… */
function uniqueName(name: string, used: Set<string>): string {
  let candidate = name;
  let n = 2;
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  while (used.has(candidate.toLowerCase())) candidate = `${stem}-${n++}${ext}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

async function download(url: string, referer: string | null): Promise<Fetched> {
  try {
    const image = await fetchImage(url, referer);
    const data = await readAll(image.body);
    return { ok: true, name: imageFileName(image.finalUrl, image.contentType), data: new Uint8Array(data) };
  } catch (err) {
    return { ok: false, url, reason: err instanceof SafeFetchError ? err.message : "échec du téléchargement" };
  }
}

/**
 * Construit le ZIP en flux. Les images sont déjà compressées (JPEG, PNG, WebP) :
 * on les range sans recompression (ZipPassThrough), ce qui est bien plus rapide.
 */
export function zipStream(bundle: Bundle, signal: AbortSignal): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let failed = false;
      const zip = new Zip((err, chunk, final) => {
        if (failed) return;
        if (err) {
          failed = true;
          controller.error(err);
          return;
        }
        controller.enqueue(chunk);
        if (final) controller.close();
      });

      const used = new Set<string>();
      const errors: string[] = [];
      let total = 0;
      let next = 0;

      // Récupération par lots de CONCURRENCY, écriture dans l'ordre de la sélection.
      const inFlight: Promise<Fetched>[] = [];
      const launch = () => {
        while (inFlight.length < CONCURRENCY && next < bundle.urls.length) {
          inFlight.push(download(bundle.urls[next++], bundle.referer));
        }
      };

      launch();
      while (inFlight.length > 0) {
        if (signal.aborted) {
          zip.terminate();
          return;
        }
        const result = await inFlight.shift()!;
        launch();

        if (!result.ok) {
          errors.push(`${result.url}\n  → ${result.reason}`);
          continue;
        }
        if (total + result.data.length > MAX_TOTAL_BYTES) {
          errors.push(`${result.name}\n  → ignorée : l'archive dépasserait 2 Go`);
          continue;
        }
        total += result.data.length;

        const entry = new ZipPassThrough(uniqueName(result.name, used));
        entry.mtime = new Date();
        zip.add(entry);
        entry.push(result.data, true);
      }

      if (errors.length > 0) {
        const report = new ZipPassThrough("_erreurs.txt");
        zip.add(report);
        const text = `${errors.length} image(s) n'ont pas pu être récupérées :\n\n${errors.join("\n\n")}\n`;
        report.push(new TextEncoder().encode(text), true);
      }

      zip.end();
    },
  });
}
