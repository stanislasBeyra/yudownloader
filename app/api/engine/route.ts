import { connection } from "next/server";

import { getEngineVersion, humanizeEngineError, updateEngine } from "@/lib/downloader/engine";
import { guardRequest } from "@/lib/downloader/guard";

/** GET /api/engine  →  { version } */
export async function GET(request: Request) {
  await connection();
  const blocked = guardRequest(request, { mutating: false });
  if (blocked) return blocked;

  try {
    return Response.json({ version: await getEngineVersion() });
  } catch (err) {
    return Response.json({ error: humanizeEngineError(err) }, { status: 500 });
  }
}

/** POST /api/engine  →  met yt-dlp à jour et renvoie { version, log } */
export async function POST(request: Request) {
  const blocked = guardRequest(request, { mutating: true });
  if (blocked) return blocked;

  try {
    const log = await updateEngine();
    const version = await getEngineVersion();
    return Response.json({ version, log });
  } catch (err) {
    return Response.json({ error: humanizeEngineError(err) }, { status: 500 });
  }
}
