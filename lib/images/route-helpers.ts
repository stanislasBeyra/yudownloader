import "server-only";

import { Readable } from "node:stream";

import { validateMediaUrl } from "@/lib/downloader/url";
import { SafeFetchError } from "@/lib/net/safe-fetch";

import { contentDisposition, fetchImage, IMAGE_SECURITY_HEADERS, imageFileName } from "./fetch-image";

/**
 * Réponse commune aux routes proxy (aperçu, inline) et file (enregistrement, attachment).
 * Paramètres : ?url=<image>&ref=<page d'origine, envoyée en Referer pour les sites anti-hotlink>
 */
export async function serveImage(request: Request, disposition: "inline" | "attachment"): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const check = validateMediaUrl(params.get("url"));
  if (!check.ok) return Response.json({ error: check.error }, { status: 400 });

  const refCheck = params.get("ref") ? validateMediaUrl(params.get("ref")) : null;
  const referer = refCheck?.ok ? refCheck.url : null;

  try {
    const image = await fetchImage(check.url, referer);
    const headers: Record<string, string> = {
      ...IMAGE_SECURITY_HEADERS,
      "Content-Type": image.contentType,
      "Content-Disposition": contentDisposition(imageFileName(image.finalUrl, image.contentType), disposition),
      "Cache-Control": disposition === "inline" ? "private, max-age=600" : "no-store",
    };
    if (image.contentLength !== null) headers["Content-Length"] = String(image.contentLength);

    // Si le navigateur abandonne (galerie fermée, défilement), on coupe aussi la requête vers le site.
    request.signal.addEventListener("abort", () => image.body.destroy());
    return new Response(Readable.toWeb(image.body) as ReadableStream<Uint8Array>, { headers });
  } catch (err) {
    const e = err instanceof SafeFetchError ? err : new SafeFetchError("Image indisponible.");
    return Response.json({ error: e.message }, { status: e.status });
  }
}
