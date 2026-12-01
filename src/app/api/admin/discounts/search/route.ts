import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { searchCollections, searchProducts } from "@/lib/discounts/queries";

const q = z.object({ kind: z.enum(["product", "collection"]), q: z.string().trim().max(80).default("") });

/** Picker search for the discount form (products / collections). */
export async function GET(req: Request) {
  let user;
  try {
    user = await requirePermission("discounts:manage");
  } catch {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!(await limitBy("discount-search", user.id, 120, 60))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const u = new URL(req.url);
  const p = q.safeParse({ kind: u.searchParams.get("kind"), q: u.searchParams.get("q") ?? "" });
  if (!p.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const items = p.data.kind === "product" ? await searchProducts(p.data.q) : await searchCollections(p.data.q);
  return NextResponse.json({ items }, { headers: { "cache-control": "no-store" } });
}
