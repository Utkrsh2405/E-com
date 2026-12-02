import { NextResponse, type NextRequest } from "next/server";
import { CART_COOKIE } from "@/lib/cart/cookie";
import { CART_META_COOKIE } from "@/lib/cart/meta";
import {
  ORDER_COOKIE_NAME,
  ORDER_COOKIE_TTL_SECONDS,
  isSafeOrderId,
  signOrderCookie,
  successCleanPath,
  verifyOrderToken,
} from "@/lib/checkout/token";

// Exchanges the one-time URL token for a signed, httpOnly cookie scoped to the success page, then redirects
// to the token-free URL so the token never stays in the address bar, history or Referer.
export async function GET(req: NextRequest, ctx: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await ctx.params;
  if (!isSafeOrderId(orderId)) return new NextResponse("Not found", { status: 404 });

  const path = successCleanPath(orderId);
  // Relative Location: stays correct behind proxies regardless of Host.
  const res = new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
  if (verifyOrderToken(orderId, req.nextUrl.searchParams.get("t") ?? undefined)) {
    res.cookies.set(ORDER_COOKIE_NAME, signOrderCookie(orderId), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path,
      maxAge: ORDER_COOKIE_TTL_SECONDS,
    });
    // The buyer is back from the payment provider: the cart has served its purpose.
    for (const name of [CART_COOKIE, CART_META_COOKIE]) res.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
  // Invalid/expired token: still redirect; the page authorizes via an existing cookie or 404s.
  return res;
}
