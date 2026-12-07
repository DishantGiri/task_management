import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/permissions";
import { subscribeUserNotifications } from "@/lib/notifications/emitter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // stream already closed
        }
      };

      // Initial connection confirmation
      send(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

      // Subscribe to real-time notifications for this user
      const unsubscribe = subscribeUserNotifications(user.id, (notif) => {
        send(`event: notification\ndata: ${JSON.stringify(notif)}\n\n`);
      });

      // Keep-alive heartbeat every 25s so Nginx / proxies keep the SSE stream open
      const heartbeat = setInterval(() => {
        send(`: ping ${Date.now()}\n\n`);
      }, 25000);

      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // ignore
        }
      });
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
