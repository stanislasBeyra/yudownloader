import { connection } from "next/server";

import { guardRequest } from "@/lib/downloader/guard";
import { serveImage } from "@/lib/images/route-helpers";

/**
 * GET /api/images/proxy?url=&ref=  →  l'image, pour l'aperçu dans la galerie.
 * Passer par le serveur contourne les protections anti-hotlink (Referer) et le CORS.
 */
export async function GET(request: Request) {
  await connection();
  const blocked = guardRequest(request, { mutating: false });
  if (blocked) return blocked;
  return serveImage(request, "inline");
}
