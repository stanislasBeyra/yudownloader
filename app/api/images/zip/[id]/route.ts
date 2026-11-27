import { connection } from "next/server";

import { guardRequest } from "@/lib/downloader/guard";
import { getBundle } from "@/lib/images/bundles";
import { contentDisposition } from "@/lib/images/fetch-image";
import { zipStream } from "@/lib/images/zip";

/** Nom d'archive lisible : « Titre de la page - images.zip ». */
function archiveName(name: string): string {
  const clean = name.replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${clean || "images"} - images.zip`;
}

/** GET /api/images/zip/:id  →  archive ZIP construite au fil de l'eau. */
export async function GET(request: Request, ctx: RouteContext<"/api/images/zip/[id]">) {
  await connection();
  const blocked = guardRequest(request, { mutating: false });
  if (blocked) return blocked;

  const { id } = await ctx.params;
  const bundle = getBundle(id);
  if (!bundle) return Response.json({ error: "Sélection introuvable ou expirée." }, { status: 404 });

  return new Response(zipStream(bundle, request.signal), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition(archiveName(bundle.name)),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
