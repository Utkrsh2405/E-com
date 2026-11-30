// Pure avatar helpers: magic-byte sniffing, storage keys, safe src.
import { randomBytes } from "node:crypto";

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export type SniffedImage = { ext: "jpg" | "png" | "webp"; mime: "image/jpeg" | "image/png" | "image/webp" };

/** Identify jpeg/png/webp from the leading bytes; the client-declared type is never trusted. */
export function sniffImageType(b: Uint8Array): SniffedImage | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return { ext: "png", mime: "image/png" };
  if (b.length >= 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP")
    return { ext: "webp", mime: "image/webp" };
  return null;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function newAvatarKey(userId: string, ext: string): string {
  if (!ID_RE.test(userId)) throw new Error("Invalid user id");
  return `avatars/${userId}-${randomBytes(8).toString("hex")}.${ext}`;
}

/** Storage key of an avatar that belongs to `userId`, derived from its public URL; null if it is not one of theirs. */
export function avatarKeyFromUrl(url: string | null | undefined, userId: string): string | null {
  if (!url || !ID_RE.test(userId)) return null;
  let pathname: string;
  try {
    pathname = new URL(url, "http://local.invalid").pathname;
  } catch {
    return null;
  }
  const m = /\/avatars\/([A-Za-z0-9_-]+-[a-f0-9]{16}\.(?:jpg|png|webp))$/.exec(pathname);
  if (!m || !m[1]!.startsWith(`${userId}-`)) return null;
  return `avatars/${m[1]}`;
}

/** Only same-origin upload paths and https URLs may be rendered as an avatar. */
export function safeAvatarSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/uploads/") && !url.includes("..") && !url.startsWith("//")) return url;
  return /^https:\/\/[^\s"'<>]+$/.test(url) ? url : null;
}

export function initials(name: string | null | undefined, email: string): string {
  const src = (name?.trim() || email.split("@")[0] || "?").split(/[\s._-]+/).filter(Boolean);
  return ((src[0]?.[0] ?? "?") + (src.length > 1 ? (src[src.length - 1]?.[0] ?? "") : "")).toUpperCase();
}
