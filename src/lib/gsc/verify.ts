// Pure helpers for Google Search Console ownership verification (safe for client and server).
export const TOKEN_RE = /^[A-Za-z0-9_-]{20,100}$/;
export const FILE_RE = /^google[0-9a-f]{8,32}\.html$/;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** Accepts a bare token or a pasted `<meta name="google-site-verification" content="...">` tag. */
export function parseMetaToken(input: string): Parsed<string> {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Paste the verification token or the full meta tag." };
  if (raw.length > 600) return { ok: false, error: "That is too long to be a verification token." };
  let candidate = raw;
  if (raw.includes("<")) {
    const tags = raw.match(/<meta\b[^>]*>/gi) ?? [];
    let found: string | null = null;
    for (const tag of tags) {
      const attrs = new Map<string, string>();
      for (const m of tag.matchAll(/([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs.set(m[1].toLowerCase(), m[2] ?? m[3] ?? "");
      if (attrs.get("name")?.toLowerCase() === "google-site-verification" && attrs.has("content")) {
        found = attrs.get("content")!;
        break;
      }
    }
    if (found === null) return { ok: false, error: 'No <meta name="google-site-verification" content="..."> tag found in what you pasted.' };
    candidate = found.trim();
  }
  if (!TOKEN_RE.test(candidate)) return { ok: false, error: "The token must be 20-100 letters, digits, dashes or underscores." };
  return { ok: true, value: candidate };
}

/** Accepts `google<hex>.html` (case-insensitive) or the pasted file contents `google-site-verification: google<hex>.html`. */
export function parseVerificationFile(input: string): Parsed<string> {
  let v = input.trim();
  if (!v) return { ok: false, error: "Enter the verification file name." };
  if (v.length > 200) return { ok: false, error: "That is too long to be a verification file name." };
  v = v.replace(/^google-site-verification:\s*/i, "").toLowerCase();
  if (!FILE_RE.test(v)) return { ok: false, error: "The file name must look like google0123456789abcdef.html." };
  return { ok: true, value: v };
}

export const verificationFileBody = (file: string): string => `google-site-verification: ${file}`;

/** True when the HTML contains the verification meta tag with exactly this token. */
export function htmlHasToken(html: string, token: string): boolean {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const r = parseMetaToken(tag);
    if (r.ok && r.value === token) return true;
  }
  return false;
}
