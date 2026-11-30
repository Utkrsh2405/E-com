import { createHmac, timingSafeEqual } from "node:crypto";

// Order-confirmation auth, two stages:
//  1. A short-lived (2h) signed link token travels once in the URL (?t=) to /checkout/confirm/<orderId>
//     (also the payment-provider return URL). That handler verifies it, sets a signed httpOnly cookie
//     scoped to the success page and redirects to the token-free URL.
//  2. The success page authorizes via that cookie (24h).
// Every signature includes an explicit purpose string so a token can't be replayed as a cookie (or vice versa),
// nor reused for anything else signed with the same secret.

const TOKEN_PURPOSE = "checkout-confirm-link:v2";
const COOKIE_PURPOSE = "checkout-confirm-cookie:v2";

export const ORDER_TOKEN_TTL_SECONDS = 60 * 60 * 2;
export const ORDER_COOKIE_TTL_SECONDS = 60 * 60 * 24;
export const ORDER_COOKIE_NAME = "order_confirm";

function secret() {
  const s = process.env.CART_SECRET ?? process.env.AUTH_SECRET;
  if (!s) throw new Error("CART_SECRET or AUTH_SECRET must be set to sign order tokens");
  return s;
}

const sign = (purpose: string, orderId: string, exp: number) =>
  createHmac("sha256", secret()).update(`${purpose}\n${orderId}\n${exp}`).digest("base64url");

const nowSec = () => Math.floor(Date.now() / 1000);

function signValue(purpose: string, orderId: string, ttlSeconds: number): string {
  const exp = nowSec() + ttlSeconds;
  return `${exp}.${sign(purpose, orderId, exp)}`;
}

function verifyValue(purpose: string, orderId: string, value: string | undefined): boolean {
  if (!value) return false;
  const parts = value.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  if (!/^\d{1,12}$/.test(expStr) || !sig) return false;
  const exp = Number(expStr);
  if (exp < nowSec()) return false;
  const expected = Buffer.from(sign(purpose, orderId, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function signOrderToken(orderId: string, ttlSeconds = ORDER_TOKEN_TTL_SECONDS): string {
  return signValue(TOKEN_PURPOSE, orderId, ttlSeconds);
}

export function verifyOrderToken(orderId: string, token: string | undefined): boolean {
  return verifyValue(TOKEN_PURPOSE, orderId, token);
}

export function signOrderCookie(orderId: string, ttlSeconds = ORDER_COOKIE_TTL_SECONDS): string {
  return signValue(COOKIE_PURPOSE, orderId, ttlSeconds);
}

export function verifyOrderCookie(orderId: string, value: string | undefined): boolean {
  return verifyValue(COOKIE_PURPOSE, orderId, value);
}

/** Order ids are cuids; reject anything that could alter a cookie Path or URL. */
export const isSafeOrderId = (orderId: string) => /^[A-Za-z0-9_-]{1,64}$/.test(orderId);

export const successCleanPath = (orderId: string) => `/checkout/success/${orderId}`;

/** Entry link handed to the buyer / payment providers; the handler there swaps the token for a cookie. */
export function successPath(orderId: string): string {
  return `/checkout/confirm/${orderId}?t=${encodeURIComponent(signOrderToken(orderId))}`;
}
