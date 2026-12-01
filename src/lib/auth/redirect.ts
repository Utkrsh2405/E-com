// Pure post-login redirect validation. Only same-origin relative paths are accepted.

/** Returns `next` if it is a safe same-origin relative path, otherwise `fallback`. */
export function safeNextPath(next: unknown, fallback: string): string {
  if (typeof next !== "string") return fallback;
  const v = next.trim();
  if (v.length === 0 || v.length > 512) return fallback;
  if (!v.startsWith("/")) return fallback;
  // "//host", "/\host" and any backslash/control chars can be interpreted as another origin by browsers.
  if (v.startsWith("//") || v.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(v)) return fallback;
  // Never bounce back into the auth pages or the Auth.js API (redirect loops / callback abuse).
  if (/^\/(api\/auth|login|signup|admin-login|account\/(login|signup|forgot-password|verify-email))(\/|\?|#|$)/.test(v)) return fallback;
  try {
    const u = new URL(v, "http://localhost");
    if (u.origin !== "http://localhost") return fallback;
  } catch {
    return fallback;
  }
  return v;
}
