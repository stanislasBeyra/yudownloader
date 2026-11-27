import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { connection } from "next/server";

import { guardRequest } from "@/lib/downloader/guard";
import { getJobFile } from "@/lib/downloader/jobs";

const MIME_TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".mov": "video/quicktime",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".opus": "audio/ogg",
  ".ogg": "audio/ogg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
};

/** Nom de fichier compatible avec tous les navigateurs (RFC 6266 + RFC 5987). */
function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "'");
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** GET /api/download/:id/file  →  envoie le fichier au navigateur. */
export async function GET(request: Request, ctx: RouteContext<"/api/download/[id]/file">) {
  await connection();
  const blocked = guardRequest(request, { mutating: false });
  if (blocked) return blocked;

  const { id } = await ctx.params;
  const file = getJobFile(id);
  if (!file) {
    return Response.json({ error: "Fichier introuvable ou déjà récupéré." }, { status: 404 });
  }

  // Le fichier reste disponible pour un nouvel enregistrement. Il est supprimé quand
  // l'interface passe à autre chose (DELETE /api/download/:id) ou à expiration (30 min).
  const body = Readable.toWeb(createReadStream(file.path)) as ReadableStream<Uint8Array>;

  return new Response(body, {
    headers: {
      "Content-Type": MIME_TYPES[path.extname(file.name).toLowerCase()] ?? "application/octet-stream",
      "Content-Length": String(file.size),
      "Content-Disposition": contentDisposition(file.name),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
