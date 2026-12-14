import { EventEmitter } from "node:events";
import type { LivePeerDTO, MeetingRealtimeEvent } from "@/lib/meetings/types";

interface InternalLivePeer extends LivePeerDTO {
  lastSeenAt: number;
}

interface InternalMeetingRuntime {
  peers: Map<string, InternalLivePeer>;
  recordingActive: boolean;
  recordingId: string | null;
  transcribingActive: boolean;
}

const PEER_STALE_MS = 45_000;

const globalForMeetings = globalThis as unknown as {
  __tqMeetingEmitter?: EventEmitter;
  __tqMeetingRuntimes?: Map<string, InternalMeetingRuntime>;
};

function getEmitter(): EventEmitter {
  if (!globalForMeetings.__tqMeetingEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(1000);
    globalForMeetings.__tqMeetingEmitter = emitter;
  }
  return globalForMeetings.__tqMeetingEmitter;
}

function getRuntimes(): Map<string, InternalMeetingRuntime> {
  if (!globalForMeetings.__tqMeetingRuntimes) {
    globalForMeetings.__tqMeetingRuntimes = new Map();
  }
  return globalForMeetings.__tqMeetingRuntimes;
}

function ensureRuntime(meetingId: string): InternalMeetingRuntime {
  const map = getRuntimes();
  let rt = map.get(meetingId);
  if (!rt) {
    rt = {
      peers: new Map(),
      recordingActive: false,
      recordingId: null,
      transcribingActive: false,
    };
    map.set(meetingId, rt);
  }
  return rt;
}

function toPeerDTO(p: InternalLivePeer): LivePeerDTO {
  return {
    peerId: p.peerId,
    participantId: p.participantId,
    userId: p.userId,
    displayName: p.displayName,
    avatarUrl: p.avatarUrl,
    role: p.role,
    isCompanion: p.isCompanion,
    breakoutRoomId: p.breakoutRoomId,
    micOn: p.micOn,
    camOn: p.camOn,
    screenOn: p.screenOn,
    speaking: p.speaking,
    handRaisedAt: p.handRaisedAt,
    joinedAt: p.joinedAt,
  };
}

export function emitMeetingEvent(
  meetingId: string,
  event: MeetingRealtimeEvent
): void {
  getEmitter().emit(`meeting:${meetingId}`, event);
}

export function subscribeMeetingEvents(
  meetingId: string,
  handler: (event: MeetingRealtimeEvent) => void
): () => void {
  const emitter = getEmitter();
  const channel = `meeting:${meetingId}`;
  emitter.on(channel, handler);
  return () => {
    emitter.off(channel, handler);
  };
}

export function pruneStaleMeetingPeers(meetingId?: string): void {
  const now = Date.now();
  const map = getRuntimes();
  const targetIds = meetingId ? [meetingId] : Array.from(map.keys());

  for (const id of targetIds) {
    const rt = map.get(id);
    if (!rt) continue;
    for (const [peerId, peer] of rt.peers.entries()) {
      if (now - peer.lastSeenAt > PEER_STALE_MS) {
        rt.peers.delete(peerId);
        emitMeetingEvent(id, {
          kind: "peer-left",
          meetingId: id,
          peerId,
          participantId: peer.participantId,
        });
      }
    }
    if (rt.peers.size === 0 && !rt.recordingActive && !rt.transcribingActive) {
      map.delete(id);
    }
  }
}

export function getLiveMeetingPeers(
  meetingId: string,
  breakoutRoomId?: string | null
): LivePeerDTO[] {
  pruneStaleMeetingPeers(meetingId);
  const rt = getRuntimes().get(meetingId);
  if (!rt) return [];
  const all = Array.from(rt.peers.values()).map(toPeerDTO);
  if (breakoutRoomId === undefined) return all;
  return all.filter((p) => (p.breakoutRoomId ?? null) === breakoutRoomId);
}

export function getLiveMeetingCounts(meetingIds: string[]): Map<string, number> {
  pruneStaleMeetingPeers();
  const out = new Map<string, number>();
  const map = getRuntimes();
  for (const id of meetingIds) {
    out.set(id, map.get(id)?.peers.size ?? 0);
  }
  return out;
}

export function getMeetingCaptureState(meetingId: string) {
  const rt = getRuntimes().get(meetingId);
  return {
    recordingActive: rt?.recordingActive ?? false,
    recordingId: rt?.recordingId ?? null,
    transcribingActive: rt?.transcribingActive ?? false,
  };
}

export function setMeetingCaptureState(
  meetingId: string,
  patch: {
    recordingActive?: boolean;
    recordingId?: string | null;
    transcribingActive?: boolean;
  }
) {
  const rt = ensureRuntime(meetingId);
  if (typeof patch.recordingActive === "boolean") {
    rt.recordingActive = patch.recordingActive;
  }
  if (patch.recordingId !== undefined) {
    rt.recordingId = patch.recordingId;
  }
  if (typeof patch.transcribingActive === "boolean") {
    rt.transcribingActive = patch.transcribingActive;
  }
  return {
    recordingActive: rt.recordingActive,
    recordingId: rt.recordingId,
    transcribingActive: rt.transcribingActive,
  };
}

/**
 * Registers a live peer in the meeting.
 * - If handoff=true or non-companion reconnect for the same participantId, evicts
 *   stale non-companion peer(s) for that participant to prevent duplicate audio/ghosts.
 * - Companion devices coexist alongside a user's primary device with mic/speaker muted.
 */
export function joinLiveMeetingPeer(
  meetingId: string,
  peer: Omit<LivePeerDTO, "joinedAt">,
  options?: { handoff?: boolean }
): {
  joinedPeer: LivePeerDTO;
  existingPeers: LivePeerDTO[];
  evictedPeerIds: string[];
} {
  pruneStaleMeetingPeers(meetingId);
  const rt = ensureRuntime(meetingId);
  const evictedPeerIds: string[] = [];

  for (const [existingPeerId, existing] of rt.peers.entries()) {
    const samePeer = existingPeerId === peer.peerId;
    const sameParticipant = existing.participantId === peer.participantId;
    const shouldEvict =
      samePeer ||
      (sameParticipant &&
        (options?.handoff || (!peer.isCompanion && !existing.isCompanion)));
    if (shouldEvict) {
      rt.peers.delete(existingPeerId);
      if (!samePeer) {
        evictedPeerIds.push(existingPeerId);
      }
    }
  }

  const entry: InternalLivePeer = {
    ...peer,
    joinedAt: new Date().toISOString(),
    lastSeenAt: Date.now(),
  };
  rt.peers.set(peer.peerId, entry);

  const existingPeers = Array.from(rt.peers.values())
    .filter(
      (p) =>
        p.peerId !== peer.peerId &&
        (p.breakoutRoomId ?? null) === (peer.breakoutRoomId ?? null)
    )
    .map(toPeerDTO);

  return {
    joinedPeer: toPeerDTO(entry),
    existingPeers,
    evictedPeerIds,
  };
}

export function updateLiveMeetingPeer(
  meetingId: string,
  peerId: string,
  patch: Partial<
    Pick<
      LivePeerDTO,
      | "micOn"
      | "camOn"
      | "screenOn"
      | "speaking"
      | "handRaisedAt"
      | "breakoutRoomId"
      | "role"
      | "isCompanion"
    >
  >
): LivePeerDTO | null {
  const rt = getRuntimes().get(meetingId);
  if (!rt) return null;
  const peer = rt.peers.get(peerId);
  if (!peer) return null;
  Object.assign(peer, patch);
  peer.lastSeenAt = Date.now();
  return toPeerDTO(peer);
}

export function updateLivePeersByParticipant(
  meetingId: string,
  participantId: string,
  patch: Partial<Pick<LivePeerDTO, "breakoutRoomId" | "role" | "handRaisedAt" | "micOn" | "camOn" | "screenOn">>
): LivePeerDTO[] {
  const rt = getRuntimes().get(meetingId);
  if (!rt) return [];
  const updated: LivePeerDTO[] = [];
  for (const peer of rt.peers.values()) {
    if (peer.participantId === participantId) {
      Object.assign(peer, patch);
      peer.lastSeenAt = Date.now();
      updated.push(toPeerDTO(peer));
    }
  }
  return updated;
}

export function touchLiveMeetingPeer(meetingId: string, peerId: string): boolean {
  const rt = getRuntimes().get(meetingId);
  if (!rt) return false;
  const peer = rt.peers.get(peerId);
  if (!peer) return false;
  peer.lastSeenAt = Date.now();
  return true;
}

export function leaveLiveMeetingPeer(
  meetingId: string,
  peerId: string
): { participantId: string; remainingCount: number } | null {
  const rt = getRuntimes().get(meetingId);
  if (!rt) return null;
  const peer = rt.peers.get(peerId);
  if (!peer) return null;
  rt.peers.delete(peerId);
  const remainingCount = rt.peers.size;
  if (remainingCount === 0 && !rt.recordingActive && !rt.transcribingActive) {
    getRuntimes().delete(meetingId);
  }
  return { participantId: peer.participantId, remainingCount };
}

export function removeParticipantPeers(
  meetingId: string,
  participantId: string
): string[] {
  const rt = getRuntimes().get(meetingId);
  if (!rt) return [];
  const removed: string[] = [];
  for (const [peerId, peer] of rt.peers.entries()) {
    if (peer.participantId === participantId) {
      rt.peers.delete(peerId);
      removed.push(peerId);
    }
  }
  return removed;
}

export function clearMeetingRuntime(meetingId: string): void {
  getRuntimes().delete(meetingId);
}
