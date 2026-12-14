export interface CallLogPayload {
  roomId: string;
  mode: "video" | "audio";
  status: "live" | "ended" | "missed" | "declined";
  durationSec?: number;
  participantsCount?: number;
  title?: string;
  meetingId?: string | null;
  declinedByName?: string;
  declinedById?: string;
}

const CALL_LOG_PREFIX = "[call:";

export function encodeCallLogToken(payload: CallLogPayload): string {
  return `${CALL_LOG_PREFIX}${JSON.stringify(payload)}]`;
}

export function parseCallLogToken(content: string): CallLogPayload | null {
  if (!content.startsWith(CALL_LOG_PREFIX) || !content.endsWith("]")) {
    return null;
  }
  const raw = content.slice(CALL_LOG_PREFIX.length, -1);
  try {
    const parsed = JSON.parse(raw) as Partial<CallLogPayload>;
    if (
      typeof parsed?.roomId !== "string" ||
      (parsed.mode !== "video" && parsed.mode !== "audio") ||
      (parsed.status !== "live" &&
        parsed.status !== "ended" &&
        parsed.status !== "missed" &&
        parsed.status !== "declined")
    ) {
      return null;
    }
    return {
      roomId: parsed.roomId,
      mode: parsed.mode,
      status: parsed.status,
      durationSec:
        typeof parsed.durationSec === "number" ? parsed.durationSec : undefined,
      participantsCount:
        typeof parsed.participantsCount === "number"
          ? parsed.participantsCount
          : undefined,
      title: typeof parsed.title === "string" ? parsed.title : undefined,
      meetingId:
        typeof parsed.meetingId === "string" || parsed.meetingId === null
          ? parsed.meetingId
          : null,
      declinedByName:
        typeof parsed.declinedByName === "string"
          ? parsed.declinedByName
          : undefined,
      declinedById:
        typeof parsed.declinedById === "string"
          ? parsed.declinedById
          : undefined,
    };
  } catch {
    return null;
  }
}

export function formatCallDurationShort(totalSeconds: number): string {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  const rem = secs % 60;
  if (hrs > 0) {
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  if (mins > 0) {
    return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  }
  return `${Math.max(1, rem)}s`;
}
