import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { filtersSchema } from "@/lib/products/list-params";
import { resolveSelection } from "@/lib/products/queries";
import { csvRow, PRODUCT_CSV_HEADER } from "@/lib/products/csv";
import { paiseToRupees } from "@/lib/products/schema";
import type { ProductOption } from "@/lib/products/variants";

const body = z
  .object({ ids: z.array(z.string().min(1).max(64)).max(1000).optional(), filter: filtersSchema.optional() })
  .refine((b) => !!b.ids !== !!b.filter);

export async function POST(req: Request) {
  let user;
  try {
    user = await requirePermission("products:read");
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
  if (!(req.headers.get("content-type") ?? "").includes("application/json"))
    return NextResponse.json({ error: "Expected JSON" }, { status: 415 });
  if (!(await limitBy("product-export", user.id, 20, 60))) return NextResponse.json({ error: "Too many exports" }, { status: 429 });
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const { ids } = await resolveSelection(b.data.ids ? { ids: b.data.ids } : { filter: b.data.filter }, 5000);
  const lines: string[] = [csvRow(PRODUCT_CSV_HEADER)];
  for (let i = 0; i < ids.length; i += 200) {
    const products = await db.product.findMany({
      where: { id: { in: ids.slice(i, i + 200) } },
      orderBy: { title: "asc" },
      include: { variants: { orderBy: { position: "asc" } } },
    });
    for (const p of products) {
      const opts = Array.isArray(p.options) ? (p.options as unknown as ProductOption[]) : [];
      for (const v of p.variants) {
        lines.push(
          csvRow([
            p.slug, p.pid, p.title, p.status, p.vendor, p.productType, p.tags.join(", "), v.sku,
            opts[0]?.name, v.option1, opts[1]?.name, v.option2, opts[2]?.name, v.option3,
            paiseToRupees(v.pricePaise), paiseToRupees(v.comparePaise), paiseToRupees(v.costPaise), v.stock, v.barcode, v.weightGrams ?? p.weightGrams,
          ]),
        );
      }
    }
  }
  await audit(user.id, "product.export", undefined, { products: ids.length });
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="products-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
