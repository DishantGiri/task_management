import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isMeetingHostOrCoHost,
  resolveMeetingActor,
} from "@/lib/meetings/security";
import { subscribeMeetingEvents } from "@/lib/meetings/realtime";
import type { MeetingRealtimeEvent } from "@/lib/meetings/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const guestToken =
    request.nextUrl.searchParams.get("guestToken") ||
    request.headers.get("x-meeting-guest-token");

  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
    select: { id: true, hostId: true },
  });
  if (!meeting) {
    return new Response("Meeting not found", { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id, guestToken);
  const isHost = isMeetingHostOrCoHost(meeting, actor);

  if (actor.participant?.isBlocked) {
    return new Response("Forbidden", { status: 403 });
  }
  if (!isHost && !actor.participant) {
    return new Response("Unauthorized", { status: 401 });
  }

  const participantId = actor.participant?.id ?? null;
  let admitted = isHost || actor.participant?.status === "ADMITTED";
  let myBreakoutRoomId = actor.participant?.breakoutRoomId ?? null;
  const isGuest = actor.kind === "guest";
  const myPeerId = request.nextUrl.searchParams.get("peerId") || null;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const send = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(
              `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
            )
          );
        } catch {
          closed = true;
        }
      };

      send("connected", {
        meetingId: meeting.id,
        admitted,
        participantId,
      });

      const unsubscribe = subscribeMeetingEvents(
        meeting.id,
        (event: MeetingRealtimeEvent) => {
          // Track mid-stream admission / breakout / removal changes for this viewer
          if (
            event.kind === "participant-updated" &&
            participantId &&
            event.participant.id === participantId
          ) {
            admitted = isHost || event.participant.status === "ADMITTED";
            myBreakoutRoomId = event.participant.breakoutRoomId ?? null;
            send("meeting", event);
            return;
          }
          if (
            event.kind === "participant-removed" &&
            participantId &&
            event.participantId === participantId
          ) {
            admitted = false;
            send("meeting", event);
            return;
          }
          if (event.kind === "meeting-ended") {
            send("meeting", event);
            return;
          }

          // Waiting-room isolation: non-admitted viewers CANNOT receive room media/chat/polls/captions
          if (!admitted) return;

          // Only hosts/co-hosts see waiting room knocks
          if (event.kind === "participant-waiting" && !isHost) return;

          // Target signaling strictly to recipient peer when peerId is known
          if (event.kind === "signal") {
            if (myPeerId && event.toPeerId !== myPeerId) return;
          }

          // Scope chat messages by breakout room and guest visibility
          if (event.kind === "chat-message") {
            if (isGuest && !event.message.visibleToGuests) return;
            const msgRoom = event.message.breakoutRoomId ?? null;
            if (msgRoom && msgRoom !== myBreakoutRoomId && !isHost) return;
          }

          send("meeting", event);
        }
      );

      const keepAlive = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
        }
      }, 20_000);

      request.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(keepAlive);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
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
