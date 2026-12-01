import { NextResponse, type NextRequest } from "next/server";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { restoreCartFromToken } from "@/lib/checkout/abandoned";
import { isWellFormedToken } from "@/lib/checkout/abandoned-core";
import { CART_COOKIE, encodeCart } from "@/lib/cart/cookie";

// Abandoned-cart recovery link: /checkout/recover/<token>. The 256-bit token is the only credential; it is compared
// in constant time, expires 14 days after the last activity, and every failure (unknown, malformed, expired,
// already recovered, rate-limited) redirects to the same place so tokens cannot be probed. The restored cart
// is re-priced from the DB at checkout like any other cart (no price or email travels in the link).
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
  const go = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, ...noStore } });

  if (!isWellFormedToken(token)) return go("/cart");
  if (!(await limitBy("recover:ip", clientIp(req.headers), 30, 600))) return go("/cart");

  const lines = await restoreCartFromToken(token);
  if (!lines) return go("/cart");

  const res = go("/checkout");
  res.cookies.set(CART_COOKIE, encodeCart(lines), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
