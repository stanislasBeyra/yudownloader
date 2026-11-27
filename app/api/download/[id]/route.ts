import { guardRequest } from "@/lib/downloader/guard";
import { cancelJob } from "@/lib/downloader/jobs";

/** DELETE /api/download/:id  →  annule la tâche et supprime ses fichiers. */
export async function DELETE(request: Request, ctx: RouteContext<"/api/download/[id]">) {
  const blocked = guardRequest(request, { mutating: true });
  if (blocked) return blocked;

  const { id } = await ctx.params;
  const found = await cancelJob(id);
  if (!found) return Response.json({ error: "Téléchargement introuvable." }, { status: 404 });
  return new Response(null, { status: 204 });
}
