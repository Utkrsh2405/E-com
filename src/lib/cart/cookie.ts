import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const CART_COOKIE = "cart";
export const MAX_LINES = 50;
export const MAX_QTY = 99;

export const cartLinesSchema = z
  .array(z.object({ v: z.string().min(1).max(64), q: z.number().int().min(1).max(MAX_QTY) }))
  .max(MAX_LINES);
export type CartLine = z.infer<typeof cartLinesSchema>[number];

function secret() {
  const s = process.env.CART_SECRET ?? process.env.AUTH_SECRET;
  if (!s) throw new Error("CART_SECRET or AUTH_SECRET must be set to sign cart cookies");
  return s;
}
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function encodeCart(lines: CartLine[]): string {
  const payload = Buffer.from(JSON.stringify(lines)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** Returns [] for missing, tampered or malformed cookies. */
export function decodeCart(raw: string | undefined): CartLine[] {
  if (!raw) return [];
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return [];
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return [];
  try {
    const parsed = cartLinesSchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString()));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}
