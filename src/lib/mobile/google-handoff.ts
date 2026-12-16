import { createHash, createHmac, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { hashToken, safeEqual } from "@/lib/mobile/tokens";

const STATE_ISSUER = "taskquay";
const STATE_AUDIENCE = "taskquay-mobile-google-oauth";
const STATE_TTL_SECONDS = 5 * 60;
const HANDOFF_TTL_MS = 60_000;
const MAX_PENDING_HANDOFFS = 500;

const CODE_CHALLENGE_RE = /^[A-Za-z0-9_-]{43,128}$/;

interface HandoffEntry {
  userId: string;
  codeChallenge: string;
  expiresAt: number;
}

// Stored on globalThis so Next.js route modules share one store in the Node process.
const g = globalThis as { __tqGoogleHandoffs?: Map<string, HandoffEntry> };
const handoffs = (g.__tqGoogleHandoffs ??= new Map<string, HandoffEntry>());

function oauthStateKey(): Uint8Array {
  const base = process.env.MOBILE_JWT_SECRET || process.env.AUTH_SECRET;
  if (!base || base.length < 32) {
    throw new Error("MOBILE_AUTH_NOT_CONFIGURED");
  }
  return new Uint8Array(
    createHmac("sha256", base).update("taskquay-mobile-google-state-v1").digest()
  );
}

export function getWebGoogleCredentials() {
  const clientId = (process.env.CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "").trim();
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

export function getCanonicalOrigin(): string {
  const raw = (
    process.env.NEXTAUTH_URL ||
    process.env.AUTH_URL ||
    process.env.APP_URL ||
    "https://taskquay.com"
  )
    .trim()
    .replace(/\/+$/, "");
  try {
    return new URL(raw).origin;
  } catch {
    return "https://taskquay.com";
  }
}

export function getGoogleCallbackUrl(): string {
  return `${getCanonicalOrigin()}/api/mobile/auth/google/callback`;
}

/**
 * Strict allowlist of mobile deep-link callback URIs that the server is
 * permitted to redirect to after Google OAuth completes.
 */
export function isAllowedMobileRedirect(raw: string | null | undefined): raw is string {
  if (!raw || raw.length > 256) return false;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }

  const allowedNativeSchemes = new Set([
    "taskquay:",
    "com.taskquay.app:",
    "com.taskquay.app.development:",
    "com.taskquay.app.preview:",
  ]);

  if (allowedNativeSchemes.has(parsed.protocol)) {
    // Handles both `taskquay://oauthredirect` (host="oauthredirect", pathname="")
    // and `taskquay:///oauthredirect` or `com.taskquay.app:/oauthredirect`
    const target = `${parsed.host}${parsed.pathname}`.replace(/^\/+|\/+$/g, "");
    return target === "oauthredirect";
  }

  // Allow Expo Go local dev callback (`exp://<host>:<port>/--/oauthredirect`)
  if (parsed.protocol === "exp:" || parsed.protocol === "exps:") {
    return parsed.pathname === "/--/oauthredirect" || parsed.pathname === "/oauthredirect";
  }

  return false;
}

export function isValidCodeChallenge(raw: string | null | undefined): raw is string {
  return Boolean(raw && CODE_CHALLENGE_RE.test(raw));
}

export async function signOAuthState(payload: {
  redirectUri: string;
  codeChallenge: string;
}): Promise<string> {
  return new SignJWT({
    r: payload.redirectUri,
    c: payload.codeChallenge,
    n: randomBytes(12).toString("base64url"),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(STATE_ISSUER)
    .setAudience(STATE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${STATE_TTL_SECONDS}s`)
    .sign(oauthStateKey());
}

export async function verifyOAuthState(
  token: string
): Promise<{ redirectUri: string; codeChallenge: string } | null> {
  try {
    const { payload } = await jwtVerify(token, oauthStateKey(), {
      issuer: STATE_ISSUER,
      audience: STATE_AUDIENCE,
      algorithms: ["HS256"],
    });
    const redirectUri = typeof payload.r === "string" ? payload.r : null;
    const codeChallenge = typeof payload.c === "string" ? payload.c : null;
    if (!isAllowedMobileRedirect(redirectUri) || !isValidCodeChallenge(codeChallenge)) {
      return null;
    }
    return { redirectUri, codeChallenge };
  } catch {
    return null;
  }
}

function sweepExpiredHandoffs() {
  const now = Date.now();
  for (const [k, v] of handoffs) {
    if (v.expiresAt <= now) handoffs.delete(k);
  }
  while (handoffs.size >= MAX_PENDING_HANDOFFS) {
    const oldest = handoffs.keys().next().value;
    if (!oldest) break;
    handoffs.delete(oldest);
  }
}

/** Issues a 60-second, single-use, PKCE-bound handoff code. */
export function issueHandoffCode(userId: string, codeChallenge: string): string {
  sweepExpiredHandoffs();
  const code = randomBytes(32).toString("base64url");
  handoffs.set(hashToken(code), {
    userId,
    codeChallenge,
    expiresAt: Date.now() + HANDOFF_TTL_MS,
  });
  return code;
}

/** Atomically consumes a handoff code after verifying PKCE S256 code_verifier. */
export function consumeHandoffCode(code: string, codeVerifier: string): string | null {
  if (!code || !codeVerifier || codeVerifier.length < 43 || codeVerifier.length > 128) {
    return null;
  }
  const key = hashToken(code);
  const entry = handoffs.get(key);
  if (!entry) return null;
  // Single-use: always delete immediately so replay or brute force is impossible.
  handoffs.delete(key);
  if (entry.expiresAt <= Date.now()) return null;

  const computedChallenge = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  if (!safeEqual(computedChallenge, entry.codeChallenge)) {
    return null;
  }
  return entry.userId;
}

export function appendQuery(baseUri: string, params: Record<string, string>): string {
  const u = new URL(baseUri);
  for (const [k, v] of Object.entries(params)) {
    u.searchParams.set(k, v);
  }
  return u.toString();
}
