import { NextResponse, type NextRequest } from "next/server";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { buildCartQuote } from "@/lib/cart/quote";
import { withApiTiming } from "@/lib/speed/timing";

// Read-only JSON of the current visitor's server-priced cart (header badges, headless widgets).
// Authorization is the signed httpOnly cart cookie itself: a caller only ever sees their own cart.
// Responses are never cached or shared. Mutations go through Server Actions (CSRF-protected by Next).
export const GET = withApiTiming("GET /api/cart", async (req: NextRequest) => {
  if (!(await limitBy("api:cart", clientIp(req.headers), 120, 60))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  try {
    const q = await buildCartQuote();
    return NextResponse.json(
      {
        currency: q.currency,
        itemCount: q.itemCount,
        subtotalPaise: q.totals.subtotalPaise,
        discountPaise: q.totals.discountPaise,
        lines: q.lines.map((l) => ({
          variantId: l.variantId,
          title: l.title,
          variantTitle: l.variantTitle,
          qty: l.qty,
          unitPaise: l.unitPaise,
          linePaise: l.linePaise,
          image: l.image,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Cart unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
});
