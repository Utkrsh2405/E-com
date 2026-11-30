import { NextResponse } from "next/server";
import { csvCell } from "@/lib/inventory/csv";
import { parseInventoryParams } from "@/lib/inventory/params";
import { getLowStockThreshold, inventoryWhere } from "@/lib/inventory/queries";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";

export async function GET(req: Request) {
  let user;
  try {
    user = await requirePermission("products:read");
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
  if (!(await limitBy("inventory-export", user.id, 10, 60))) return NextResponse.json({ error: "Too many exports" }, { status: 429 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const p = parseInventoryParams(sp);
  const low = await getLowStockThreshold();
  const rows = await db.productVariant.findMany({
    where: inventoryWhere(p, low),
    orderBy: [{ product: { title: "asc" } }, { position: "asc" }, { id: "asc" }],
    take: 20_000,
    select: { sku: true, barcode: true, title: true, stock: true, allowBackorder: true, costPaise: true, pricePaise: true, product: { select: { title: true, trackInventory: true } } },
  });
  const header = ["product", "variant", "sku", "barcode", "on_hand", "tracked", "allow_backorder", "cost", "price", "stock_value_cost"];
  const major = (n: number | null) => (n === null ? "" : (n / 100).toFixed(2));
  const lines = [header.join(",")].concat(
    rows.map((r) =>
      [
        r.product.title, r.title ?? "", r.sku, r.barcode ?? "", r.stock,
        r.product.trackInventory ? "yes" : "no", r.allowBackorder ? "yes" : "no",
        major(r.costPaise), major(r.pricePaise), r.costPaise === null ? "" : major(r.costPaise * Math.max(r.stock, 0)),
      ].map(csvCell).join(","),
    ),
  );
  await audit(user.id, "inventory.export", undefined, { rows: rows.length });
  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="inventory-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
