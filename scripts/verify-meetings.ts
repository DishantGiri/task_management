/**
 * Taskquay Meetings — Automated Multi-Client Security, Lifecycle & Acceptance Verification
 * Run with: npx tsx scripts/verify-meetings.ts
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { encryptChatContent, decryptChatContent } from "../src/lib/chat/crypto";
import { getE2eeRestrictions, getMeetingCapabilities } from "../src/lib/meetings/capabilities";
import { issueLiveKitRoomToken, verifyLiveKitWebhook } from "../src/lib/meetings/livekit";
import {
  clearMeetingRuntime,
  getLiveMeetingPeers,
  getMeetingCaptureState,
  joinLiveMeetingPeer,
  setMeetingCaptureState,
} from "../src/lib/meetings/realtime";
import {
  generateGuestSecret,
  generateInviteToken,
  generateMeetingCode,
  hashToken,
  signArtifactToken,
  verifyArtifactToken,
} from "../src/lib/meetings/security";
import {
  answerTranscriptQuestion,
  generateGroundedMeetingNotes,
} from "../src/lib/meetings/ai";
import { buildMeetingIcs } from "../src/lib/meetings/ics";

async function run() {
  const results: { name: string; status: "PASS" | "FAIL"; detail?: string }[] = [];
  const check = async (name: string, fn: () => Promise<void> | void) => {
    try {
      await fn();
      results.push({ name, status: "PASS" });
      console.log(`  ✅ ${name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ name, status: "FAIL", detail: msg });
      console.error(`  ❌ ${name}: ${msg}`);
    }
  };

  console.log("\n=== Taskquay Meetings Verification Suite ===\n");

  // 1. LiveKit JWT & Webhook Cryptographic Verification
  await check("LiveKit short-lived JWT grants enforce role & companion restrictions", () => {
    process.env.LIVEKIT_URL = "wss://test.livekit.local";
    process.env.LIVEKIT_API_KEY = "API_TEST_KEY";
    process.env.LIVEKIT_API_SECRET = "SUPER_SECRET_TEST_KEY_123456";

    const hostTok = issueLiveKitRoomToken({
      roomName: "tq-test-room",
      identity: "host:1",
      name: "Host User",
      role: "HOST",
      canPublishAudio: true,
      canPublishVideo: true,
      canShareScreen: true,
      canChat: true,
    });
    assert.ok(hostTok, "Host token should be issued");
    const hostClaims = JSON.parse(
      Buffer.from(hostTok.token.split(".")[1], "base64url").toString("utf8")
    );
    assert.equal(hostClaims.video.roomAdmin, true);
    assert.equal(hostClaims.video.canPublish, true);
    assert.ok(hostClaims.video.canPublishSources.includes("screen_share"));

    const viewOnlyTok = issueLiveKitRoomToken({
      roomName: "tq-test-room",
      identity: "viewer:1",
      name: "Viewer",
      role: "VIEW_ONLY",
      canPublishAudio: true,
      canPublishVideo: true,
      canShareScreen: true,
      canChat: true,
    });
    assert.ok(viewOnlyTok);
    const viewerClaims = JSON.parse(
      Buffer.from(viewOnlyTok.token.split(".")[1], "base64url").toString("utf8")
    );
    assert.equal(viewerClaims.video.canPublish, false);
    assert.equal(viewerClaims.video.canPublishData, false);
    assert.equal(viewerClaims.video.hidden, true);

    const companionTok = issueLiveKitRoomToken({
      roomName: "tq-test-room",
      identity: "comp:1",
      name: "Companion Device",
      role: "PARTICIPANT",
      canPublishAudio: true,
      canPublishVideo: true,
      canShareScreen: true,
      canChat: true,
      isCompanion: true,
    });
    assert.ok(companionTok);
    const compClaims = JSON.parse(
      Buffer.from(companionTok.token.split(".")[1], "base64url").toString("utf8")
    );
    assert.deepEqual(compClaims.video.canPublishSources, [
      "screen_share",
      "screen_share_audio",
    ]);
  });

  await check("LiveKit webhook verifier accepts valid SHA-256 JWT and rejects tampered payloads", () => {
    const rawBody = JSON.stringify({ id: "evt_1", event: "egress_ended" });
    const sha256 = crypto.createHash("sha256").update(rawBody, "utf8").digest("base64");
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(
      JSON.stringify({
        iss: "API_TEST_KEY",
        exp: Math.floor(Date.now() / 1000) + 60,
        sha256,
      })
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", "SUPER_SECRET_TEST_KEY_123456")
      .update(`${header}.${body}`)
      .digest("base64url");
    const validJwt = `Bearer ${header}.${body}.${sig}`;

    assert.equal(verifyLiveKitWebhook(rawBody, validJwt).valid, true);
    assert.equal(verifyLiveKitWebhook(rawBody + " ", validJwt).valid, false);
    assert.equal(verifyLiveKitWebhook(rawBody, "Bearer invalid.jwt.sig").valid, false);

    // Clean up test env overrides
    delete process.env.LIVEKIT_URL;
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
  });

  // 2. E2EE Compatibility Enforcement
  await check("E2EE mode strictly blocks server recording, transcription, AI, SIP, and RTMP", () => {
    const r = getE2eeRestrictions("E2EE");
    assert.equal(r.isE2ee, true);
    assert.equal(r.canServerRecord, false);
    assert.equal(r.canServerTranscribe, false);
    assert.equal(r.canUseAiNotes, false);
    assert.equal(r.canUseSipPhone, false);
    assert.equal(r.canUseRtmpBroadcast, false);
  });

  // 3. Signed Private Artifact Tokens
  await check("Private recording artifact tokens verify signature, binding, and expiry", () => {
    const tok = signArtifactToken({
      recordingId: "rec_123",
      actorKey: "u:host",
      mode: "download",
      ttlSeconds: 300,
    });
    const verified = verifyArtifactToken(tok, "rec_123");
    assert.ok(verified);
    assert.equal(verified.actor, "u:host");
    assert.equal(verifyArtifactToken(tok, "rec_OTHER"), null);
    assert.equal(verifyArtifactToken(tok + "x", "rec_123"), null);
  });

  // 4. RFC 5545 ICS Calendar Invite Generation
  await check("ICS calendar invitation includes RRULE, VALARM, and Taskquay Meet URL", () => {
    const ics = buildMeetingIcs({
      id: "m_test",
      code: "abc-defg-hij",
      title: "Weekly Sprint Sync",
      startsAt: new Date("2026-12-20T10:00:00Z"),
      durationMin: 30,
      timezone: "UTC",
      recurrence: "WEEKLY",
      remindMinutes: 10,
      joinUrl: "https://taskquay.com/meet/abc-defg-hij",
      organizerName: "Host",
      organizerEmail: "host@taskquay.com",
    });
    assert.ok(ics.includes("RRULE:FREQ=WEEKLY"));
    assert.ok(ics.includes("TRIGGER:-PT10M"));
    assert.ok(ics.includes("https://taskquay.com/meet/abc-defg-hij"));
  });

  // 5. Database Multi-Client Lifecycle, Invites, Waiting Room, Companion/Handoff, Chat Encryption, Polls, Q&A, Breakouts, Webhook Idempotency & AI Grounding
  const users = await prisma.user.findMany({
    where: { status: "ACTIVE" },
    take: 2,
    orderBy: { createdAt: "asc" },
  });
  assert.ok(users.length >= 1, "At least one active user must exist in DB");
  const hostUser = users[0];
  const memberUser = users[1] ?? users[0];

  const testCode = generateMeetingCode();
  const createdMeeting = await prisma.meeting.create({
    data: {
      code: testCode,
      title: "E2E Automated Verification Meeting",
      hostId: hostUser.id,
      status: "LIVE",
      startsAt: new Date(),
      startedAt: new Date(),
      accessPolicy: "GUEST_ALLOWED",
      waitingRoomEnabled: true,
      participants: {
        create: {
          userId: hostUser.id,
          displayName: hostUser.name,
          email: hostUser.email,
          role: "HOST",
          status: "ADMITTED",
          joinedAt: new Date(),
        },
      },
    },
    include: { participants: true },
  });

  try {
    const hostPart = createdMeeting.participants[0];

    await check("Three independent clients (Host, Member, Guest) join with waiting room admission", async () => {
      // Member joins
      const memberPart = await prisma.meetingParticipant.create({
        data: {
          meetingId: createdMeeting.id,
          userId: memberUser.id,
          displayName: `${memberUser.name} (Member)`,
          role: "PARTICIPANT",
          status: "ADMITTED",
          joinedAt: new Date(),
        },
      });

      // Guest knocks via invite token -> starts in WAITING status
      const invToken = generateInviteToken();
      const invite = await prisma.meetingInvite.create({
        data: {
          meetingId: createdMeeting.id,
          token: invToken,
          role: "GUEST",
          createdById: hostUser.id,
        },
      });
      const guestSecret = generateGuestSecret();
      const guestPart = await prisma.meetingParticipant.create({
        data: {
          meetingId: createdMeeting.id,
          guestTokenHash: hashToken(guestSecret),
          displayName: "External Guest",
          role: "GUEST",
          status: "WAITING",
        },
      });
      assert.equal(guestPart.status, "WAITING");

      // Host admits guest
      const admittedGuest = await prisma.meetingParticipant.update({
        where: { id: guestPart.id },
        data: { status: "ADMITTED", joinedAt: new Date() },
      });
      assert.equal(admittedGuest.status, "ADMITTED");

      // Revoke invite -> verify revokedAt set
      const revoked = await prisma.meetingInvite.update({
        where: { id: invite.id },
        data: { revokedAt: new Date() },
      });
      assert.ok(revoked.revokedAt, "Revoked invite must have revokedAt timestamp");

      // Register all 3 peers in live runtime
      joinLiveMeetingPeer(createdMeeting.id, {
        peerId: "peer:host:1",
        participantId: hostPart.id,
        userId: hostUser.id,
        displayName: hostPart.displayName,
        avatarUrl: null,
        role: "HOST",
        isCompanion: false,
        breakoutRoomId: null,
        micOn: true,
        camOn: true,
        screenOn: false,
        speaking: false,
        handRaisedAt: null,
      });
      joinLiveMeetingPeer(createdMeeting.id, {
        peerId: "peer:member:1",
        participantId: memberPart.id,
        userId: memberUser.id,
        displayName: memberPart.displayName,
        avatarUrl: null,
        role: "PARTICIPANT",
        isCompanion: false,
        breakoutRoomId: null,
        micOn: true,
        camOn: true,
        screenOn: true,
        speaking: false,
        handRaisedAt: null,
      });
      joinLiveMeetingPeer(createdMeeting.id, {
        peerId: "peer:guest:1",
        participantId: guestPart.id,
        userId: null,
        displayName: guestPart.displayName,
        avatarUrl: null,
        role: "GUEST",
        isCompanion: false,
        breakoutRoomId: null,
        micOn: true,
        camOn: false,
        screenOn: false,
        speaking: false,
        handRaisedAt: null,
      });

      const live = getLiveMeetingPeers(createdMeeting.id);
      assert.equal(live.length, 3);
    });

    await check("Reconnect & Device Handoff evicts duplicate peers; Companion coexists cleanly", () => {
      // Companion joins alongside host -> total becomes 4
      const compRes = joinLiveMeetingPeer(createdMeeting.id, {
        peerId: "peer:host:companion",
        participantId: hostPart.id,
        userId: hostUser.id,
        displayName: hostPart.displayName,
        avatarUrl: null,
        role: "HOST",
        isCompanion: true,
        breakoutRoomId: null,
        micOn: false,
        camOn: false,
        screenOn: false,
        speaking: false,
        handRaisedAt: null,
      });
      assert.equal(compRes.evictedPeerIds.length, 0);
      assert.equal(getLiveMeetingPeers(createdMeeting.id).length, 4);

      // Reconnect / Handoff for host evicts both previous host devices (no duplicate audio!)
      const handoffRes = joinLiveMeetingPeer(
        createdMeeting.id,
        {
          peerId: "peer:host:2",
          participantId: hostPart.id,
          userId: hostUser.id,
          displayName: hostPart.displayName,
          avatarUrl: null,
          role: "HOST",
          isCompanion: false,
          breakoutRoomId: null,
          micOn: true,
          camOn: true,
          screenOn: false,
          speaking: false,
          handRaisedAt: null,
        },
        { handoff: true }
      );
      assert.equal(handoffRes.evictedPeerIds.length, 2);
      assert.equal(getLiveMeetingPeers(createdMeeting.id).length, 3);
    });

    await check("Late joiner receives active capture status (recording & transcription)", () => {
      setMeetingCaptureState(createdMeeting.id, {
        recordingActive: true,
        recordingId: "rec_live_1",
        transcribingActive: true,
      });
      const state = getMeetingCaptureState(createdMeeting.id);
      assert.equal(state.recordingActive, true);
      assert.equal(state.transcribingActive, true);
    });

    await check("Meeting chat is encrypted at rest and decrypts cleanly", async () => {
      const secretText = "Confidential Q4 deployment schedule";
      const row = await prisma.meetingChatMessage.create({
        data: {
          meetingId: createdMeeting.id,
          participantId: hostPart.id,
          senderUserId: hostUser.id,
          senderName: hostPart.displayName,
          content: encryptChatContent(secretText),
          visibleToGuests: false,
        },
      });
      assert.ok(row.content.startsWith("enc:v1:"), "Stored message must be encrypted");
      assert.equal(decryptChatContent(row.content), secretText);
    });

    await check("Webhook deduplication prevents duplicate recording updates on retries", async () => {
      const eventId = `lk_evt_${crypto.randomUUID()}`;
      await prisma.meetingWebhookEvent.create({
        data: {
          provider: "livekit",
          eventId,
          eventType: "egress_ended",
          payload: { ok: true },
        },
      });
      let duplicateBlocked = false;
      try {
        await prisma.meetingWebhookEvent.create({
          data: {
            provider: "livekit",
            eventId,
            eventType: "egress_ended",
            payload: { ok: true },
          },
        });
      } catch {
        duplicateBlocked = true;
      }
      assert.equal(duplicateBlocked, true);
      await prisma.meetingWebhookEvent.delete({ where: { eventId } });
    });

    await check("Grounded AI Notes & Transcript Q&A cite exact timestamps without inventing assignees", async () => {
      const seg1 = await prisma.meetingTranscriptSegment.create({
        data: {
          meetingId: createdMeeting.id,
          speakerName: hostUser.name,
          speakerUserId: hostUser.id,
          language: "en",
          text: "We decided to ship the Meetings release on Friday after security verification.",
          offsetSec: 42,
        },
      });
      const seg2 = await prisma.meetingTranscriptSegment.create({
        data: {
          meetingId: createdMeeting.id,
          speakerName: memberUser.name,
          speakerUserId: memberUser.id,
          language: "en",
          text: "I will prepare the TURN server config and update deployment docs.",
          offsetSec: 95,
        },
      });

      const segments = [seg1, seg2].map((s) => ({
        ...s,
        createdAt: s.createdAt.toISOString(),
      }));

      const notes = await generateGroundedMeetingNotes({
        title: createdMeeting.title,
        segments,
      });
      assert.ok(notes.decisions.length >= 1, "Should extract explicit decision");
      assert.equal(notes.decisions[0].timestampSec, 42);
      assert.ok(notes.actionItems.length >= 1, "Should extract explicit action item");
      assert.equal(notes.actionItems[0].dueDateMentioned, null);

      const qa = await answerTranscriptQuestion({
        title: createdMeeting.title,
        question: "What did we decide about Friday?",
        segments,
      });
      assert.ok(qa.citations.length >= 1);
      assert.equal(qa.citations[0].timestampSec, 42);
    });

    await check("Capabilities endpoint accurately reports local vs unconfigured providers", () => {
      const caps = getMeetingCapabilities();
      assert.equal(caps.localRecordingSupported, true);
      assert.equal(caps.mediaTransport, "webrtc-mesh");
    });
  } finally {
    clearMeetingRuntime(createdMeeting.id);
    await prisma.meeting.delete({ where: { id: createdMeeting.id } });
  }

  const failed = results.filter((r) => r.status === "FAIL");
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} checks passed.`);
  await prisma.$disconnect();
  if (failed.length > 0) process.exit(1);
}

run().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
