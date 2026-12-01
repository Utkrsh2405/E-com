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
