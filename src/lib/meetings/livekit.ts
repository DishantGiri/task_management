import crypto from "node:crypto";
import type { MeetingParticipantRole } from "@prisma/client";

export interface LiveKitVideoGrant {
  room: string;
  roomJoin?: boolean;
  roomAdmin?: boolean;
  roomRecord?: boolean;
  canPublish?: boolean;
  canPublishSources?: ("camera" | "microphone" | "screen_share" | "screen_share_audio")[];
  canSubscribe?: boolean;
  canPublishData?: boolean;
  hidden?: boolean;
}

function getLiveKitConfig() {
  const url = (
    process.env.LIVEKIT_URL ||
    process.env.NEXT_PUBLIC_LIVEKIT_URL ||
    ""
  ).trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || "").trim();
  return {
    url,
    httpUrl: url.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:"),
    apiKey,
    apiSecret,
    configured: Boolean(url && apiKey && apiSecret),
  };
}

function signHs256Jwt(payload: Record<string, unknown>, secret: string): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
    "utf8"
  ).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${sig}`;
}

/**
 * Issues a short-lived LiveKit room JWT strictly derived from Taskquay's
 * server-side role and meeting moderation permissions.
 */
export function issueLiveKitRoomToken(params: {
  roomName: string;
  identity: string;
  name: string;
  role: MeetingParticipantRole;
  canPublishAudio: boolean;
  canPublishVideo: boolean;
  canShareScreen: boolean;
  canChat: boolean;
  isCompanion?: boolean;
  ttlSeconds?: number;
}): { token: string; wsUrl: string; expiresAt: number } | null {
  const cfg = getLiveKitConfig();
  if (!cfg.configured) return null;

  const now = Math.floor(Date.now() / 1000);
  const exp = now + (params.ttlSeconds ?? 900); // 15-minute short-lived token
  const isViewOnly = params.role === "VIEW_ONLY";
  const isHost = params.role === "HOST" || params.role === "CO_HOST";

  const sources: LiveKitVideoGrant["canPublishSources"] = [];
  if (!isViewOnly) {
    if (params.canPublishAudio && !params.isCompanion) {
      sources.push("microphone");
    }
    if (params.canPublishVideo && !params.isCompanion) {
      sources.push("camera");
    }
    if (params.canShareScreen) {
      sources.push("screen_share", "screen_share_audio");
    }
  }

  const video: LiveKitVideoGrant = {
    room: params.roomName,
    roomJoin: true,
    roomAdmin: isHost,
    canSubscribe: true,
    canPublish: sources.length > 0,
    canPublishSources: sources,
    canPublishData: !isViewOnly && params.canChat,
    hidden: isViewOnly,
  };

  const token = signHs256Jwt(
    {
      iss: cfg.apiKey,
      sub: params.identity,
      name: params.name,
      nbf: now - 5,
      exp,
      jti: crypto.randomUUID(),
      metadata: JSON.stringify({
        role: params.role,
        companion: Boolean(params.isCompanion),
      }),
      video,
    },
    cfg.apiSecret
  );

  return { token, wsUrl: cfg.url, expiresAt: exp };
}

async function callLiveKitTwirp<T>(
  servicePath: string,
  body: Record<string, unknown>,
  grant: Record<string, unknown>
): Promise<{ ok: boolean; data?: T; error?: string }> {
  const cfg = getLiveKitConfig();
  if (!cfg.configured) {
    return { ok: false, error: "LiveKit is not configured" };
  }
  const now = Math.floor(Date.now() / 1000);
  const adminToken = signHs256Jwt(
    {
      iss: cfg.apiKey,
      nbf: now - 5,
      exp: now + 60,
      jti: crypto.randomUUID(),
      video: grant,
    },
    cfg.apiSecret
  );

  try {
    const res = await fetch(`${cfg.httpUrl}/twirp/${servicePath}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return { ok: false, error: txt || `LiveKit HTTP ${res.status}` };
    }
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "LiveKit request failed",
    };
  }
}

export async function livekitUpdateParticipantPermissions(params: {
  roomName: string;
  identity: string;
  canPublish: boolean;
  canPublishData: boolean;
  canPublishSources: ("camera" | "microphone" | "screen_share" | "screen_share_audio")[];
}) {
  return callLiveKitTwirp(
    "livekit.RoomService/UpdateParticipant",
    {
      room: params.roomName,
      identity: params.identity,
      permission: {
        can_subscribe: true,
        can_publish: params.canPublish,
        can_publish_data: params.canPublishData,
        can_publish_sources: params.canPublishSources.map((s) => {
          if (s === "camera") return 1;
          if (s === "microphone") return 2;
          if (s === "screen_share") return 3;
          return 4;
        }),
      },
    },
    { room: params.roomName, roomAdmin: true }
  );
}

export async function livekitRemoveParticipant(
  roomName: string,
  identity: string
) {
  return callLiveKitTwirp(
    "livekit.RoomService/RemoveParticipant",
    { room: roomName, identity },
    { room: roomName, roomAdmin: true }
  );
}

export async function livekitStartRoomRecording(params: {
  roomName: string;
  filepath: string;
}) {
  return callLiveKitTwirp<{ egress_id?: string }>(
    "livekit.Egress/StartRoomCompositeEgress",
    {
      room_name: params.roomName,
      layout: "speaker",
      file_outputs: [
        {
          file_type: 1, // MP4
          filepath: params.filepath,
        },
      ],
    },
    { room: params.roomName, roomRecord: true }
  );
}

export async function livekitStartRtmpBroadcast(params: {
  roomName: string;
  rtmpUrl: string;
}) {
  return callLiveKitTwirp<{ egress_id?: string }>(
    "livekit.Egress/StartRoomCompositeEgress",
    {
      room_name: params.roomName,
      layout: "speaker",
      stream_outputs: [
        {
          protocol: 1, // RTMP
          urls: [params.rtmpUrl],
        },
      ],
    },
    { room: params.roomName, roomRecord: true }
  );
}

export async function livekitStopEgress(egressId: string) {
  return callLiveKitTwirp(
    "livekit.Egress/StopEgress",
    { egress_id: egressId },
    { roomRecord: true }
  );
}

export async function livekitDialSipParticipant(params: {
  roomName: string;
  phoneNumber: string;
  displayName: string;
}) {
  const trunkId = (process.env.LIVEKIT_SIP_TRUNK_ID || "").trim();
  if (!trunkId) {
    return { ok: false, error: "LIVEKIT_SIP_TRUNK_ID is not configured" };
  }
  return callLiveKitTwirp<{ participant_id?: string }>(
    "livekit.SIP/CreateSIPParticipant",
    {
      sip_trunk_id: trunkId,
      sip_call_to: params.phoneNumber,
      room_name: params.roomName,
      participant_identity: `sip:${params.phoneNumber}`,
      participant_name: params.displayName,
    },
    { room: params.roomName, roomAdmin: true }
  );
}

/**
 * Verifies a LiveKit webhook request using its Authorization JWT + SHA-256 body hash.
 */
export function verifyLiveKitWebhook(
  rawBody: string,
  authHeader: string | null
): { valid: boolean; error?: string } {
  const cfg = getLiveKitConfig();
  if (!cfg.configured) {
    return { valid: false, error: "LiveKit webhook secret not configured" };
  }
  if (!authHeader) {
    return { valid: false, error: "Missing Authorization header" };
  }
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const parts = token.split(".");
  if (parts.length !== 3) {
    return { valid: false, error: "Malformed JWT" };
  }
  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", cfg.apiSecret)
    .update(`${header}.${body}`)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, error: "Invalid webhook signature" };
  }

  try {
    const claims = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as { iss?: string; exp?: number; sha256?: string };

    if (claims.iss !== cfg.apiKey) {
      return { valid: false, error: "Issuer mismatch" };
    }
    if (claims.exp && claims.exp < Math.floor(Date.now() / 1000) - 30) {
      return { valid: false, error: "Expired webhook token" };
    }
    if (claims.sha256) {
      const actualHash = crypto
        .createHash("sha256")
        .update(rawBody, "utf8")
        .digest("base64");
      if (actualHash !== claims.sha256) {
        return { valid: false, error: "Payload SHA-256 mismatch" };
      }
    }
    return { valid: true };
  } catch {
    return { valid: false, error: "Invalid JWT claims" };
  }
}
