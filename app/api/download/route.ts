import { guardRequest, readJson } from "@/lib/downloader/guard";
import { startJob } from "@/lib/downloader/jobs";
import { validateMediaUrl } from "@/lib/downloader/url";

/** POST /api/download  { url, optionId }  →  { id } */
export async function POST(request: Request) {
  const blocked = guardRequest(request, { mutating: true });
  if (blocked) return blocked;

  const body = await readJson(request);
  const check = validateMediaUrl(body?.url);
  if (!check.ok) return Response.json({ error: check.error }, { status: 400 });

  const optionId = typeof body?.optionId === "string" ? body.optionId : "";
  const result = await startJob(check.url, optionId);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

  return Response.json({ id: result.id }, { status: 202 });
}
