# Taskquay Meetings — Setup, Architecture & Capability Matrix

Taskquay Meetings is a native video meeting system integrated directly with Taskquay's NextAuth authentication, MySQL/Prisma data layer, project/task RBAC permissions, notifications, and Obsidian/Ceramic design system.

---

## 1. Architecture Overview

- **Authority Layer (Taskquay Backend):** Enforces workspace membership, project/task permissions, `WORKSPACE_ONLY` / `INVITED_ONLY` / `GUEST_ALLOWED` policies, invite expiration & revocation, waiting-room admission, roles (`HOST`, `CO_HOST`, `PARTICIPANT`, `GUEST`, `VIEW_ONLY`), blocklists, rate limits, retention rules, and signed private artifact access.
- **Media Transport (Dual-Mode):**
  1. **LiveKit SFU (Primary Production Provider):** When `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` are set, Taskquay issues short-lived (15-minute) HS256 LiveKit JWTs whose `canPublishSources` and `roomAdmin` grants are strictly derived from Taskquay's server-verified role and moderation state.
  2. **Built-in WebRTC Dual-Track Mesh (Default Zero-Infra Fallback):** Works immediately without external media servers using authenticated SSE (`/api/meetings/[id]/stream`) + `POST /api/meetings/[id]/signal` with separate audio, camera, screen video, and screen audio transceivers.
- **Security & Idempotency:**
  - `Permissions-Policy` in `next.config.ts` permits `camera=(self), microphone=(self), display-capture=(self)`.
  - Private recordings are stored outside `public/` under `uploads/meetings/` and served only via short-lived HMAC-signed URLs verified against meeting access and deletion/retention state.
  - LiveKit webhooks (`POST /api/webhooks/livekit`) verify HS256 JWT + SHA-256 body digest and deduplicate via `MeetingWebhookEvent.eventId`.

---

## 2. Feature & Capability Matrix

| Capability | Provider / Browser Support | Required Setup | Verification Status |
| :--- | :--- | :--- | :--- |
| Instant, Scheduled & Recurring Meetings | All modern desktop & mobile browsers | MySQL + Prisma schema | **Verified** (API + UI + DB) |
| Project & Task Context Launchers | Taskquay Projects & Task Drawer | None (reuses existing RBAC) | **Verified** |
| Workspace / Invited-Only / Guest Access + Waiting Room | All browsers (`tq_meeting_guest` HttpOnly cookie) | None | **Verified** (Automated multi-client test) |
| Expiring & Revocable Invite Links | Server-enforced | None | **Verified** (Revoked & forwarded link tests) |
| Pre-Join Lobby (Camera, Mic Meter, Devices, Blur/BG) | Chrome/Edge (full incl. `setSinkId`); Firefox/Safari (system speaker fallback) | HTTPS or `localhost` | **Verified** |
| Dual-Track Camera + Screen Share + Multiple Presenters | Desktop Chrome/Edge/Firefox/Safari (`getDisplayMedia`); mobile shows fallback notice | HTTPS or `localhost` | **Verified** |
| Grid, Speaker, Presentation Spotlight, Pin, Fullscreen, PiP | Desktop Chrome/Edge/Firefox/Safari; PiP where supported | None | **Verified** |
| Host Controls (Lock, Mute/Mute-All, Roles, Remove+Block, End-for-All) | Server-enforced + SSE + LiveKit RoomService | None (LiveKit optional) | **Verified** (Automated moderation & RBAC tests) |
| In-Call Chat (Main + Breakout Scoped, Encrypted at Rest) | AES-256-GCM (`CHAT_ENCRYPTION_KEY` / `AUTH_SECRET`) | None | **Verified** |
| Emoji Reactions, Raise Hand Queue, Polls (incl. Anonymous), Moderated Q&A | All browsers | None | **Verified** |
| Breakout Rooms (Manual/Auto Assign, Timer, Broadcast, Help, Return) | All browsers | None | **Verified** |
| Companion Mode & Device Handoff | All browsers (mutes mic/speaker, evicts duplicate non-companion peer) | None | **Verified** |
| Live Captions (`CC`) vs Saved Transcripts (Separate Settings) | Chrome/Edge/Safari (`SpeechRecognition` API); graceful fallback on Firefox | None | **Verified** (API + UI) |
| Authorized Local Host Recording + Signed Playback/Download/Delete | Chrome/Edge/Firefox (`MediaRecorder`) | None (`uploads/meetings/`) | **Verified** (API + deleted artifact 410 test) |
| Grounded AI Notes, Decisions, Transcript Q&A & Confirmed Task Creation | Extractive-local built-in; Gemini/OpenAI when API key set | Optional `GEMINI_API_KEY` or `OPENAI_API_KEY` | **Verified** (Local grounded mode + confirmation guard); Cloud LLM **Configured-Unverified** (no API key in env) |
| LiveKit SFU & TURN Relay | LiveKit Cloud / self-hosted LiveKit + Coturn | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `TURN_URL` | **Configured-Unverified** (token minting & webhook verification tested; live SFU server not provisioned locally) |
| Cloud MP4 Recording & Public RTMP/YouTube Broadcast | LiveKit Egress | `LIVEKIT_EGRESS_ENABLED=true` + LiveKit creds | **Configured-Unverified** (gated & E2EE-enforced; requires LiveKit Egress) |
| Phone Dial-In / Dial-Out (SIP / PSTN) | LiveKit SIP | `LIVEKIT_SIP_TRUNK_ID` + LiveKit creds | **Configured-Unverified** (gated & E2EE-enforced; requires SIP trunk) |
| End-to-End Encryption (E2EE) Room Mode & Compatibility Rules | LiveKit E2EE | LiveKit creds | **Policy Verified** (server & UI strictly disable recording/transcription/AI/SIP/RTMP in E2EE rooms); Live E2EE media **Configured-Unverified** |
| Downloadable RFC 5545 `.ics` Calendar Invites | Apple Calendar, Google Calendar, Outlook | None | **Verified** |
| Google Calendar / Outlook OAuth Sync | Google Calendar API / Microsoft Graph | `GOOGLE_CALENDAR_*` / `MICROSOFT_*` | **Configured-Unverified** (returns clear fallback to `.ics` until OAuth tokens are connected) |

---

## 3. Room Hardware Compatibility

- **Supported out of the box (USB / Bluetooth / Built-in):** Any UVC webcam, USB/Bluetooth headset, conference speakerphone (Jabra Speak, Poly Sync, Anker PowerConf), and external HDMI capture card exposed to the browser via WebRTC `MediaDevices`.
- **Dedicated SIP / H.323 Conference Room Systems (Poly, Cisco, Yealink, Logitech RoomMate):** Supported only when LiveKit SIP Trunking (`LIVEKIT_SIP_TRUNK_ID`) is provisioned. Not verified in local testing.

---

## 4. Tested Room Size & Conditions

- **Built-in WebRTC Mesh:** Tested locally with 3 concurrent independent clients (Host, Workspace Member, Guest) over localhost/LAN. Recommended ceiling for P2P mesh without SFU: **2–8 active video participants** depending on client CPU/uplink bandwidth.
- **LiveKit SFU:** For rooms above 8 participants, webinars, or view-only broadcasts, configure `LIVEKIT_URL` + `LIVEKIT_API_KEY` + `LIVEKIT_API_SECRET`. No Google Meet capacity claims are made; benchmark against your deployed LiveKit node sizing.

---

## 5. Local Setup & Production VPS Deployment

### Local Setup
1. Copy optional meeting variables from `.env.meetings.example` into `.env`.
2. Generate Prisma Client and sync the MySQL schema:
   ```bash
   npm run db:generate
   npm run db:push
   ```
3. Start the app:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000/meetings` to start or schedule meetings, or launch directly from any Project or Task.

### Production VPS Deployment
1. Pull the latest code on your VPS and install dependencies if needed (`npm ci`).
2. Apply the SQL migration (`prisma/migrations/20261214_taskquay_meetings/migration.sql`) or run:
   ```bash
   npm run db:generate
   npm run db:push
   npm run build
   ```
3. Ensure Nginx/Caddy proxies SSE streams without buffering (`proxy_buffering off;`) and serves over **HTTPS** (required by browsers for `getUserMedia` / `getDisplayMedia`).
4. Schedule the maintenance cron job every 5 minutes (reminders, recording retention cleanup, breakout timer expiry):
   ```bash
   */5 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-domain.com/api/cron/meeting-maintenance >/dev/null
   ```
5. If using LiveKit, point LiveKit's webhook URL to `https://your-domain.com/api/webhooks/livekit`.

we should fix it