/** Allowed shape of a coupon code (after normalization). */
export const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;

export const DIGITS = "0123456789";
export const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
export const ALNUM_SAFE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0 O 1 I L
export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const LETTERS_SAFE = "ABCDEFGHJKMNPQRSTUVWXYZ";
export const DIGITS_SAFE = "23456789";

export type Rng = (maxExclusive: number) => number;
/** Unbiased CSPRNG integer in [0, n) via Web Crypto (works in Node and browsers). */
export const secureRng: Rng = (n) => {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / n) * n;
  do globalThis.crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
};

/** trim + uppercase + strip inner whitespace. Rate limiting attempts is the caller's job. */
export function normalizeCode(input: string): string {
  return String(input ?? "").trim().replace(/\s+/g, "").toUpperCase();
}

export function isValidCode(code: string): boolean {
  return CODE_RE.test(code);
}

export type CodeCharset = "alnum" | "letters" | "digits";

function setFor(kind: CodeCharset, safe: boolean): string {
  if (kind === "digits") return safe ? DIGITS_SAFE : DIGITS;
  if (kind === "letters") return safe ? LETTERS_SAFE : LETTERS;
  return safe ? ALNUM_SAFE : ALNUM;
}

export type GenOptions = {
  /** e.g. "SUMMER-####-XXXX": # digit, X charset char, A letter. Other chars are literal. Overrides prefix/length/suffix. */
  pattern?: string;
  prefix?: string;
  suffix?: string;
  length?: number;
  charset?: CodeCharset;
  /** exclude ambiguous characters (0/O, 1/I/L) */
  safe?: boolean;
};

const clean = (s: string | undefined) => (s ?? "").toUpperCase().replace(/[^A-Z0-9_-]/g, "");

type Token = string | { set: string };

function compile(o: GenOptions): Token[] {
  const safe = o.safe ?? true;
  const kind = o.charset ?? "alnum";
  const tokens: Token[] = [];
  if (o.pattern) {
    for (const ch of o.pattern.toUpperCase()) {
      if (ch === "#") tokens.push({ set: safe ? DIGITS_SAFE : DIGITS });
      else if (ch === "X") tokens.push({ set: setFor(kind, safe) });
      else if (ch === "A") tokens.push({ set: safe ? LETTERS_SAFE : LETTERS });
      else if (/[A-Z0-9_-]/.test(ch)) tokens.push(ch);
    }
    return tokens;
  }
  const len = Math.min(Math.max(Math.trunc(o.length ?? 8), 4), 24);
  const pre = clean(o.prefix);
  const suf = clean(o.suffix);
  if (pre) tokens.push(pre);
  for (let i = 0; i < len; i++) tokens.push({ set: setFor(kind, safe) });
  if (suf) tokens.push(suf);
  return tokens;
}

/** Number of distinct codes the options can produce. */
export function keyspace(o: GenOptions): number {
  let total = 1;
  for (const t of compile(o)) {
    if (typeof t !== "string") total *= t.set.length;
    if (!Number.isFinite(total) || total > 1e15) return 1e15;
  }
  return total;
}

export function generateCode(o: GenOptions, rng: Rng = secureRng): string {
  let out = "";
  for (const t of compile(o)) out += typeof t === "string" ? t : t.set[rng(t.set.length)];
  return out;
}

export function validateGenOptions(o: GenOptions, count: number): string | null {
  const tokens = compile(o);
  const random = tokens.filter((t) => typeof t !== "string").length;
  if (random < 3) return "Pattern needs at least 3 random characters (#, X or A).";
  const sample = generateCode(o, () => 0);
  if (!CODE_RE.test(sample)) return "Generated codes must be 3-40 characters of A-Z, 0-9, _ or - and start with a letter or digit.";
  if (keyspace(o) < count * 4) return "Pattern is too short for that many unique codes. Add characters or reduce the quantity.";
  return null;
}

/**
 * Generate `count` unique codes. `findTaken` reports which candidates already exist (DB, other batches).
 * Retries on collision; throws if uniqueness cannot be reached.
 */
export async function generateUniqueCodes(
  count: number,
  o: GenOptions,
  findTaken: (candidates: string[]) => Promise<Set<string>>,
  rng: Rng = secureRng,
): Promise<string[]> {
  const err = validateGenOptions(o, count);
  if (err) throw new Error(err);
  const result = new Set<string>();
  for (let round = 0; round < 12 && result.size < count; round++) {
    const need = count - result.size;
    const cand = new Set<string>();
    const target = Math.ceil(need * 1.1) + 5;
    let guard = 0;
    while (cand.size < target && guard++ < target * 20) {
      const c = generateCode(o, rng);
      if (!result.has(c)) cand.add(c);
    }
    const list = [...cand];
    const taken = await findTaken(list);
    for (const c of list) {
      if (result.size >= count) break;
      if (!taken.has(c)) result.add(c);
    }
  }
  if (result.size < count) throw new Error("Could not generate enough unique codes. Lengthen the pattern.");
  return [...result];
}

/* ---------- gift card codes ---------- */

/** XXXX-XXXX-XXXX-XXXX from an unambiguous alphabet using a CSPRNG (~77 bits). */
export function generateGiftCardCode(rng: Rng = secureRng): string {
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let s = "";
    for (let i = 0; i < 4; i++) s += ALNUM_SAFE[rng(ALNUM_SAFE.length)];
    groups.push(s);
  }
  return groups.join("-");
}

/** Accept codes typed with/without dashes, any case. Returns canonical form or null. */
export function normalizeGiftCardCode(input: string): string | null {
  const s = String(input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length !== 16) return null;
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12)}`;
}
