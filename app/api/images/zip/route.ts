import { guardRequest, readJson } from "@/lib/downloader/guard";
import { validateMediaUrl } from "@/lib/downloader/url";
import { createBundle, MAX_BUNDLE_IMAGES } from "@/lib/images/bundles";

/** POST /api/images/zip  { urls: string[], ref?: string, name?: string }  →  { id } */
export async function POST(request: Request) {
  const blocked = guardRequest(request, { mutating: true });
  if (blocked) return blocked;

  const body = await readJson(request);
  const rawUrls = Array.isArray(body?.urls) ? body.urls : [];
  if (rawUrls.length === 0) return Response.json({ error: "Aucune image sélectionnée." }, { status: 400 });
  if (rawUrls.length > MAX_BUNDLE_IMAGES) {
    return Response.json({ error: `Au plus ${MAX_BUNDLE_IMAGES} images par archive.` }, { status: 400 });
  }

  const urls: string[] = [];
  for (const raw of rawUrls) {
    const check = validateMediaUrl(raw);
    if (check.ok) urls.push(check.url);
  }
  if (urls.length === 0) return Response.json({ error: "Aucun lien d'image valide." }, { status: 400 });

  const ref = typeof body?.ref === "string" ? validateMediaUrl(body.ref) : null;
  const name = typeof body?.name === "string" ? body.name : "images";

  const id = createBundle([...new Set(urls)], ref?.ok ? ref.url : null, name);
  return Response.json({ id }, { status: 201 });
}
