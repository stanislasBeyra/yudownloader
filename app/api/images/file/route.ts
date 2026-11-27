import { connection } from "next/server";

import { guardRequest } from "@/lib/downloader/guard";
import { serveImage } from "@/lib/images/route-helpers";

/** GET /api/images/file?url=&ref=  →  une seule image, enregistrée directement par le navigateur. */
export async function GET(request: Request) {
  await connection();
  const blocked = guardRequest(request, { mutating: false });
  if (blocked) return blocked;
  return serveImage(request, "attachment");
}
