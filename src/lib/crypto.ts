import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM vault for admin-entered API keys. Payload format: iv.tag.ciphertext (base64url).
function key(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) throw new Error("ENCRYPTION_KEY is not set");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return buf;
}

export function encryptJson(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ct].map((b) => b.toString("base64url")).join(".");
}

export function decryptJson<T = unknown>(payload: string): T {
  const [iv, tag, ct] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(pt.toString("utf8")) as T;
}

/** Short secrets are fully masked; longer ones reveal only the last 4 chars (and a known public prefix). */
export function maskSecret(secret: string): string {
  if (secret.length < 24) return "****";
  const prefix = /^(rzp_(?:live|test)_|sk_(?:live|test)_|whsec_|pk_(?:live|test)_)/.exec(secret)?.[0] ?? "";
  return `${prefix}****${secret.slice(-4)}`;
}
