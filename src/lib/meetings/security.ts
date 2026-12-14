import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { Meeting, MeetingParticipant } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  canAccessProject,
  getCurrentUser,
  type SessionUser,
} from "@/lib/permissions";

export const GUEST_COOKIE_NAME = "tq_meeting_guest";

function getSigningSecret(): string {
  const secret = (
    process.env.MEETING_SIGNING_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "taskquay-dev-meeting-secret"
  ).trim();
  return secret;
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function generateMeetingCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz";
  const part = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = "";
    for (let i = 0; i < len; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  };
  return `${part(3)}-${part(4)}-${part(3)}`;
}

export function generateInviteToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function generateGuestSecret(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function generateSipPin(): string {
  return String(crypto.randomInt(100000, 999999));
}

/* --------------------- Signed private artifact URLs --------------------- */

interface ArtifactTokenPayload {
  rid: string;
  actor: string;
  mode: "play" | "download";
  exp: number;
}

export function signArtifactToken(params: {
  recordingId: string;
  actorKey: string;
  mode: "play" | "download";
  ttlSeconds?: number;
}): string {
  const payload: ArtifactTokenPayload = {
    rid: params.recordingId,
    actor: params.actorKey,
    mode: params.mode,
    exp: Math.floor(Date.now() / 1000) + (params.ttlSeconds ?? 900),
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifyArtifactToken(
  token: string,
  expectedRecordingId: string
): ArtifactTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(body)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as ArtifactTokenPayload;
    if (parsed.rid !== expectedRecordingId) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/* --------------------- Sliding-window rate limiter ---------------------- */

const globalForRateLimit = globalThis as unknown as {
  __tqMeetingRateLimits?: Map<string, number[]>;
};

export function checkMeetingRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  if (!globalForRateLimit.__tqMeetingRateLimits) {
    globalForRateLimit.__tqMeetingRateLimits = new Map();
  }
  const map = globalForRateLimit.__tqMeetingRateLimits;
  const now = Date.now();
  const cutoff = now - windowMs;
  const entries = (map.get(bucketKey) ?? []).filter((ts) => ts > cutoff);
  if (entries.length >= maxRequests) {
    const oldest = entries[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    map.set(bucketKey, entries);
    return { allowed: false, retryAfterSec };
  }
  entries.push(now);
  map.set(bucketKey, entries);
  return { allowed: true, retryAfterSec: 0 };
}

/* --------------------- Actor & Authorization ---------------------------- */

export interface MeetingActor {
  kind: "user" | "guest" | "anonymous";
  user: SessionUser | null;
  guestTokenHash: string | null;
  participant: MeetingParticipant | null;
  actorKey: string;
}

export async function getGuestTokenFromRequest(
  explicitToken?: string | null
): Promise<string | null> {
  if (explicitToken && explicitToken.trim()) return explicitToken.trim();
  try {
    const store = await cookies();
    return store.get(GUEST_COOKIE_NAME)?.value ?? null;
  } catch {
    return null;
  }
}

export async function resolveMeetingActor(
  meetingId: string,
  explicitGuestToken?: string | null
): Promise<MeetingActor> {
  const user = await getCurrentUser();
  if (user) {
    const participant = await prisma.meetingParticipant.findFirst({
      where: { meetingId, userId: user.id },
      orderBy: { updatedAt: "desc" },
    });
    return {
      kind: "user",
      user,
      guestTokenHash: null,
      participant,
      actorKey: `u:${user.id}`,
    };
  }

  const rawGuest = await getGuestTokenFromRequest(explicitGuestToken);
  if (rawGuest) {
    const tokenHash = hashToken(rawGuest);
    const participant = await prisma.meetingParticipant.findFirst({
      where: { meetingId, guestTokenHash: tokenHash },
      orderBy: { updatedAt: "desc" },
    });
    return {
      kind: "guest",
      user: null,
      guestTokenHash: tokenHash,
      participant,
      actorKey: `g:${tokenHash.slice(0, 16)}`,
    };
  }

  return {
    kind: "anonymous",
    user: null,
    guestTokenHash: null,
    participant: null,
    actorKey: "anon",
  };
}

export function isMeetingHostOrCoHost(
  meeting: Pick<Meeting, "hostId">,
  actor: MeetingActor
): boolean {
  if (actor.user) {
    if (actor.user.role === "ADMIN") return true;
    if (meeting.hostId === actor.user.id) return true;
    if (
      actor.participant &&
      (actor.participant.role === "HOST" || actor.participant.role === "CO_HOST")
    ) {
      return true;
    }
  }
  return false;
}

export async function canUserSeeMeeting(
  user: SessionUser,
  meeting: Pick<
    Meeting,
    "id" | "hostId" | "accessPolicy" | "projectId" | "departmentId"
  >
): Promise<boolean> {
  if (user.role === "ADMIN" || meeting.hostId === user.id) return true;

  // Check if invited or already a non-blocked participant
  const [invite, participant] = await Promise.all([
    prisma.meetingInvite.findFirst({
      where: {
        meetingId: meeting.id,
        revokedAt: null,
        OR: [{ userId: user.id }, { email: user.email.toLowerCase() }],
      },
      select: { id: true, expiresAt: true },
    }),
    prisma.meetingParticipant.findFirst({
      where: { meetingId: meeting.id, userId: user.id, isBlocked: false },
      select: { id: true, status: true },
    }),
  ]);

  if (
    invite &&
    (!invite.expiresAt || invite.expiresAt.getTime() > Date.now())
  ) {
    return true;
  }
  if (participant && participant.status !== "REMOVED" && participant.status !== "DENIED") {
    return true;
  }

  if (meeting.accessPolicy === "INVITED_ONLY") {
    return false;
  }

  if (meeting.projectId) {
    return canAccessProject(user, meeting.projectId);
  }

  // WORKSPACE_ONLY or GUEST_ALLOWED: any active workspace member can see/join
  return true;
}

export async function canActorAccessArtifacts(
  meeting: Pick<
    Meeting,
    | "id"
    | "hostId"
    | "accessPolicy"
    | "projectId"
    | "departmentId"
    | "allowGuestHistory"
  >,
  actor: MeetingActor
): Promise<boolean> {
  if (actor.participant?.isBlocked) return false;
  if (actor.user) {
    return canUserSeeMeeting(actor.user, meeting);
  }
  // Guests only see post-meeting artifacts if explicitly allowed by meeting policy
  // AND they were admitted to this meeting.
  if (
    actor.kind === "guest" &&
    meeting.allowGuestHistory &&
    actor.participant &&
    (actor.participant.status === "ADMITTED" ||
      actor.participant.status === "LEFT")
  ) {
    return true;
  }
  return false;
}

export async function recordMeetingAudit(params: {
  meetingId: string;
  actorUserId?: string | null;
  actorName: string;
  action: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.meetingAuditEvent.create({
      data: {
        meetingId: params.meetingId,
        actorUserId: params.actorUserId ?? null,
        actorName: params.actorName.slice(0, 120),
        action: params.action.slice(0, 64),
        targetId: params.targetId ?? null,
        metadata: params.metadata ? (params.metadata as object) : undefined,
      },
    });
  } catch {
    // non-fatal audit write
  }
}
