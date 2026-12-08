import crypto from "crypto";

const PREFIX = "enc:v1:";
const IV_LENGTH = 12; // 96-bit recommended IV for AES-256-GCM

let cachedKey: Buffer | null | undefined;

function getChatEncryptionKey(): Buffer | null {
  if (cachedKey !== undefined) return cachedKey;

  const dedicated = (process.env.CHAT_ENCRYPTION_KEY || "").trim();
  if (dedicated) {
    // Accept 64-char hex key directly, or derive a 32-byte key via SHA-256
    if (/^[0-9a-fA-F]{64}$/.test(dedicated)) {
      cachedKey = Buffer.from(dedicated, "hex");
    } else {
      cachedKey = crypto.createHash("sha256").update(dedicated, "utf8").digest();
    }
    return cachedKey;
  }

  // Fallback: derive a dedicated chat sub-key from AUTH_SECRET so encryption
  // works out-of-the-box without blocking existing deployments.
  const fallbackSecret = (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    ""
  ).trim();
  if (!fallbackSecret) {
    cachedKey = null;
    return null;
  }

  cachedKey = crypto
    .createHash("sha256")
    .update(`lakshya-chat-at-rest-v1:${fallbackSecret}`, "utf8")
    .digest();
  return cachedKey;
}

/**
 * Encrypts a chat message with AES-256-GCM before storing in MySQL.
 * Returns "" for empty strings. Uses a fresh random 96-bit IV per message.
 */
export function encryptChatContent(plaintext: string): string {
  if (!plaintext) return "";
  if (plaintext.startsWith(PREFIX)) return plaintext;

  const key = getChatEncryptionKey();
  if (!key) return plaintext;

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("base64")}:${authTag.toString(
    "base64"
  )}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts an AES-256-GCM encrypted chat message.
 * Backward-compatible: legacy plaintext rows (without "enc:v1:" prefix)
 * are returned untouched.
 */
export function decryptChatContent(stored: string): string {
  if (!stored || !stored.startsWith(PREFIX)) {
    return stored;
  }

  const key = getChatEncryptionKey();
  if (!key) return "[Encrypted message]";

  try {
    const rest = stored.slice(PREFIX.length);
    const parts = rest.split(":");
    if (parts.length !== 3) return "[Encrypted message]";

    const iv = Buffer.from(parts[0], "base64");
    const authTag = Buffer.from(parts[1], "base64");
    const ciphertext = Buffer.from(parts[2], "base64");

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "[Encrypted message]";
  }
}

export function isEncryptedChatContent(value: string): boolean {
  return value.startsWith(PREFIX);
}
