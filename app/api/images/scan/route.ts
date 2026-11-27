import { guardRequest, readJson } from "@/lib/downloader/guard";
import { validateMediaUrl } from "@/lib/downloader/url";
import { scanUrl } from "@/lib/images/scan";

/** POST /api/images/scan  { url }  →  ScanResult (images de la page, ou l'image elle-même) */
export async function POST(request: Request) {
  const blocked = guardRequest(request, { mutating: true });
  if (blocked) return blocked;

  const body = await readJson(request);
  const check = validateMediaUrl(body?.url);
  if (!check.ok) return Response.json({ error: check.error }, { status: 400 });

  const outcome = await scanUrl(check.url);
  if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
  return Response.json(outcome.result);
}
