import { connection } from "next/server";

import { guardRequest } from "@/lib/downloader/guard";
import { subscribe } from "@/lib/downloader/jobs";
import type { JobProgress } from "@/lib/downloader/types";

const TERMINAL = new Set<JobProgress["status"]>(["ready", "error", "cancelled"]);
const HEARTBEAT_MS = 15_000;

/** GET /api/download/:id/events  →  flux SSE de la progression. */
export async function GET(request: Request, ctx: RouteContext<"/api/download/[id]/events">) {
  await connection();
  const blocked = guardRequest(request, { mutating: false });
  if (blocked) return blocked;

  const { id } = await ctx.params;
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        cleanup();
        try {
          controller.close();
        } catch {
          /* déjà fermé par le client */
        }
      };

      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      const unsubscribe = subscribe(id, (snap) => {
        send("progress", snap);
        if (TERMINAL.has(snap.status)) queueMicrotask(close);
      });

      if (!unsubscribe) {
        send("gone", { error: "Téléchargement introuvable ou expiré." });
        close();
        return;
      }

      const heartbeat = setInterval(() => {
        if (!closed) controller.enqueue(encoder.encode(": ping\n\n"));
      }, HEARTBEAT_MS);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };
      request.signal.addEventListener("abort", close);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
