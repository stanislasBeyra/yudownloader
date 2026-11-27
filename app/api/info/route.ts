import { guardRequest, readJson } from "@/lib/downloader/guard";
import { getMediaInfo } from "@/lib/downloader/info";
import { validateMediaUrl } from "@/lib/downloader/url";

/** POST /api/info  { url }  →  MediaInfo */
export async function POST(request: Request) {
  const blocked = guardRequest(request, { mutating: true });
  if (blocked) return blocked;

  const body = await readJson(request);
  const check = validateMediaUrl(body?.url);
  if (!check.ok) return Response.json({ error: check.error }, { status: 400 });

  const result = await getMediaInfo(check.url);
  if (!result.ok) return Response.json({ error: result.error }, { status: 422 });

  return Response.json(result.info);
}
