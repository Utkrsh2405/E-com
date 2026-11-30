import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";

// Non-line cart state that must survive navigation: discount codes, buyer note and the shipping estimate inputs.
// Stored in a signed httpOnly cookie. It is only an INPUT: codes are re-validated by the discount engine on every
// price computation and on placeOrder, so tampering can never produce a discount the engine would not grant.

export const CART_META_COOKIE = "cart_meta";
export const MAX_CODES = 5;

export const cartMetaSchema = z.object({
  codes: z.array(z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/)).max(MAX_CODES).default([]),
  note: z.string().max(500).optional(),
  country: z.string().length(2).toUpperCase().optional(),
  state: z.string().max(100).optional(),
  pin: z.string().max(12).optional(),
});
export type CartMeta = z.infer<typeof cartMetaSchema>;

const PURPOSE = "cart-meta:v1";

function secret() {
  const s = process.env.CART_SECRET ?? process.env.AUTH_SECRET;
  if (!s) throw new Error("CART_SECRET or AUTH_SECRET must be set to sign cart cookies");
  return s;
}
const sign = (payload: string) => createHmac("sha256", secret()).update(`${PURPOSE}\n${payload}`).digest("base64url");

export function encodeMeta(meta: CartMeta): string {
  const payload = Buffer.from(JSON.stringify(meta)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeMeta(raw: string | undefined): CartMeta {
  const empty: CartMeta = { codes: [] };
  if (!raw || raw.length > 2000) return empty;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return empty;
  const a = Buffer.from(sign(payload));
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return empty;
  try {
    const parsed = cartMetaSchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString()));
    return parsed.success ? parsed.data : empty;
  } catch {
    return empty;
  }
}

export async function readCartMeta(): Promise<CartMeta> {
  return decodeMeta((await cookies()).get(CART_META_COOKIE)?.value);
}

export async function writeCartMeta(meta: CartMeta): Promise<void> {
  const store = await cookies();
  const empty = meta.codes.length === 0 && !meta.note && !meta.country && !meta.pin && !meta.state;
  if (empty) {
    store.delete(CART_META_COOKIE);
    return;
  }
  store.set(CART_META_COOKIE, encodeMeta(meta), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearCartMeta(): Promise<void> {
  (await cookies()).delete(CART_META_COOKIE);
}

/** Normalizes a user-typed code (uppercase, trimmed); null when it cannot be a valid code. */
export function normalizeCode(raw: string): string | null {
  const c = raw.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(c) ? c : null;
}
