import { z } from "zod";

/**
 * Safe URL helpers for admin-authored content.
 * Allowed: same-site paths ("/x") and absolute http(s) URLs. Everything else
 * (javascript:, data:, vbscript:, protocol-relative "//", backslash tricks) is rejected.
 */
export function isSafeUrl(value: string): boolean {
  const v = value.trim();
  if (!v || v.length > 2048) return false;
  if (/[\u0000-\u001f\u007f\\]/.test(v)) return false;
  if (v.startsWith("/")) return !v.startsWith("//");
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/** Returns the URL if safe, else null. Use at render time as a second line of defence. */
export function safeHref(value: string | undefined | null): string | null {
  if (!value) return null;
  return isSafeUrl(value) ? value.trim() : null;
}

/** Required safe URL. */
export const urlField = z.string().trim().max(2048).refine(isSafeUrl, "Must be an https:// URL or a /path");
/** Optional safe URL ("" allowed). */
export const optionalUrlField = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => v === "" || isSafeUrl(v), "Must be an https:// URL or a /path")
  .default("");

export type VideoSource =
  | { kind: "youtube"; src: string }
  | { kind: "vimeo"; src: string }
  | { kind: "mp4"; src: string };

const YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
const ID_RE = /^[A-Za-z0-9_-]{6,20}$/;

/** Only https YouTube/Vimeo links (converted to embed URLs) or direct https .mp4 files. */
export function parseVideoUrl(raw: string): VideoSource | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase();

  if (host === "youtu.be") {
    const id = u.pathname.split("/")[1] ?? "";
    return ID_RE.test(id) ? { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  }
  if (YT_HOSTS.has(host)) {
    let id = "";
    if (u.pathname === "/watch") id = u.searchParams.get("v") ?? "";
    else {
      const m = /^\/(?:embed|shorts)\/([^/]+)/.exec(u.pathname);
      id = m?.[1] ?? "";
    }
    return ID_RE.test(id) ? { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  }
  if (host === "vimeo.com" || host === "www.vimeo.com" || host === "player.vimeo.com") {
    const m = /^\/(?:video\/)?(\d{5,12})(?:\/|$)/.exec(u.pathname);
    return m ? { kind: "vimeo", src: `https://player.vimeo.com/video/${m[1]}` } : null;
  }
  if (u.pathname.toLowerCase().endsWith(".mp4")) return { kind: "mp4", src: u.toString() };
  return null;
}
