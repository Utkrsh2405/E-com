import { getSiteUrl } from "@/lib/site-url";
import { z } from "zod";
import { db } from "@/lib/db";
import { csvLine, safeFilename, type CsvValue } from "./csv";
import { TEMPLATE_HEADERS, marketHeaders } from "./templates";

export const EXPORT_KINDS = ["products", "customers", "orders", "inventory", "discounts"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

export const exportParams = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "DRAFT", "ARCHIVED"]).optional(),
  vendor: z.string().trim().max(120).optional(),
  collection: z.string().trim().max(120).optional(),
  ids: z.string().max(20_000).optional(), // comma-separated product ids (selected)
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export type ExportParams = z.infer<typeof exportParams>;

const BATCH = 500;
const MAX_ROWS = 200_000;
const money = (p: number | null | undefined) => (p == null ? "" : (p / 100).toFixed(2));

type RowGen = AsyncGenerator<CsvValue[]>;

function absUrl(u: string): string {
  const base = getSiteUrl();
  return u.startsWith("/") && base ? base.replace(/\/$/, "") + u : u;
}

async function* products(p: ExportParams): RowGen {
  const markets = await db.market.findMany({ where: { isPrimary: false }, orderBy: { handle: "asc" }, select: { id: true, handle: true } });
  yield [...TEMPLATE_HEADERS, ...marketHeaders(markets.map((m) => m.handle))];
  const ids = p.ids ? p.ids.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 1000) : null;
  const where = {
    ...(ids ? { id: { in: ids } } : {}),
    ...(p.status ? { status: p.status } : {}),
    ...(p.vendor ? { vendor: p.vendor } : {}),
    ...(p.collection ? { collections: { some: { collection: { slug: p.collection } } } } : {}),
    ...(p.q ? { OR: [{ title: { contains: p.q, mode: "insensitive" as const } }, { slug: { contains: p.q, mode: "insensitive" as const } }, { variants: { some: { sku: { contains: p.q, mode: "insensitive" as const } } } }] } : {}),
  };
  let cursor: string | undefined;
  let emitted = 0;
  for (;;) {
    const batch = await db.product.findMany({
      where,
      take: 200,
      orderBy: { id: "asc" },
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      include: {
        seoMeta: true,
        variants: { orderBy: [{ position: "asc" }, { sku: "asc" }], include: { marketPrices: true } },
        media: { orderBy: { position: "asc" }, include: { media: true } },
        collections: { include: { collection: { select: { slug: true } } } },
      },
    });
    if (!batch.length) return;
    cursor = batch[batch.length - 1].id;
    for (const pr of batch) {
      const opts = (Array.isArray(pr.options) ? pr.options : []) as { name?: string }[];
      const rows = Math.max(pr.variants.length, pr.media.length);
      for (let i = 0; i < rows; i++) {
        const v = pr.variants[i];
        const im = pr.media[i];
        const first = i === 0;
        const mediaById = new Map(pr.media.map((m) => [m.mediaId, m.media]));
        const vimg = v?.imageMediaId ? mediaById.get(v.imageMediaId) : undefined;
        const r: Record<string, CsvValue> = {
          Handle: pr.slug,
          ...(first
            ? {
                Title: pr.title,
                Body: pr.description ?? "",
                Vendor: pr.vendor ?? "",
                Type: pr.productType ?? "",
                Tags: pr.tags.join(", "),
                Status: pr.status.toLowerCase(),
                "Option1 Name": opts[0]?.name ?? "",
                "Option2 Name": opts[1]?.name ?? "",
                "Option3 Name": opts[2]?.name ?? "",
                Collection: pr.collections.map((c) => c.collection.slug).join(", "),
                "SEO Title": pr.seoMeta?.title ?? "",
                "SEO Description": pr.seoMeta?.description ?? "",
                HSN: pr.hsnCode ?? "",
                PID: pr.pid ?? "",
              }
            : {}),
          ...(v
            ? {
                "Option1 Value": v.option1 ?? "",
                "Option2 Value": v.option2 ?? "",
                "Option3 Value": v.option3 ?? "",
                "Variant SKU": v.sku,
                "Variant Barcode": v.barcode ?? "",
                "Variant Price": money(v.pricePaise),
                "Variant Compare At Price": money(v.comparePaise),
                "Variant Cost": money(v.costPaise),
                "Variant Inventory Qty": v.stock,
                "Variant Weight (g)": v.weightGrams ?? "",
                "Variant Image": vimg ? absUrl(vimg.url) : "",
              }
            : {}),
          ...(im ? { "Image Src": absUrl(im.media.url), "Image Position": im.position, "Image Alt": im.media.altText ?? "" } : {}),
        };
        if (v) {
          for (const m of markets) {
            const mp = v.marketPrices.find((x) => x.marketId === m.id);
            if (mp) {
              r[`Price ${m.handle}`] = money(mp.pricePaise);
              r[`Compare ${m.handle}`] = money(mp.comparePaise);
            }
          }
        }
        const headers = [...TEMPLATE_HEADERS, ...marketHeaders(markets.map((m) => m.handle))];
        yield headers.map((h) => r[h] ?? "");
        if (++emitted >= MAX_ROWS) return;
      }
    }
  }
}

async function* customers(): RowGen {
  yield ["Email", "Name", "Phone", "Tags", "Marketing consent", "Notes", "Orders", "Created at"];
  let cursor: string | undefined;
  let emitted = 0;
  for (;;) {
    const batch = await db.customer.findMany({ take: BATCH, orderBy: { id: "asc" }, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}), include: { _count: { select: { orders: true } } } });
    if (!batch.length) return;
    cursor = batch[batch.length - 1].id;
    for (const c of batch) {
      yield [c.email, c.name ?? "", c.phone ?? "", c.tags.join(", "), c.marketingConsent ? "yes" : "no", c.notes ?? "", c._count.orders, c.createdAt];
      if (++emitted >= MAX_ROWS) return;
    }
  }
}

async function* orders(p: ExportParams): RowGen {
  yield ["Order", "Date", "Status", "Customer email", "Currency", "Subtotal", "Discount", "Discount codes", "Shipping", "Tax", "Total", "Payment method", "Shipping country", "Shipping city", "Postal code", "Tags", "Line title", "Line SKU", "Line qty", "Line unit price"];
  const range = {
    ...(p.from ? { gte: new Date(`${p.from}T00:00:00.000Z`) } : {}),
    ...(p.to ? { lte: new Date(`${p.to}T23:59:59.999Z`) } : {}),
  };
  const where = { status: { not: "DRAFT" as const }, ...(p.from || p.to ? { createdAt: range } : {}) };
  let cursor: string | undefined;
  let emitted = 0;
  for (;;) {
    const batch = await db.order.findMany({ where, take: 200, orderBy: { id: "asc" }, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}), include: { items: true, customer: { select: { email: true } } } });
    if (!batch.length) return;
    cursor = batch[batch.length - 1].id;
    for (const o of batch) {
      const a = (o.shippingAddress ?? {}) as Record<string, unknown>;
      const s = (k: string) => (typeof a[k] === "string" ? (a[k] as string) : "");
      const base = [o.number, o.createdAt, o.status, o.customer?.email ?? "", o.currency, money(o.subtotalPaise), money(o.discountPaise), o.discountCodes.join(" "), money(o.shippingPaise), money(o.taxPaise), money(o.totalPaise), o.paymentMethod ?? "", s("country"), s("city"), s("postalCode"), o.tags.join(", ")];
      if (!o.items.length) yield [...base, "", "", "", ""];
      for (const it of o.items) {
        yield [...base, it.title, it.sku, it.quantity, money(it.pricePaise)];
        if (++emitted >= MAX_ROWS) return;
      }
    }
  }
}

async function* inventory(): RowGen {
  yield ["SKU", "Product", "PID", "Variant", "Barcode", "On hand", "Cost", "Price", "Allow backorder"];
  let cursor: string | undefined;
  let emitted = 0;
  for (;;) {
    const batch = await db.productVariant.findMany({ take: BATCH, orderBy: { id: "asc" }, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}), include: { product: { select: { title: true, pid: true } } } });
    if (!batch.length) return;
    cursor = batch[batch.length - 1].id;
    for (const v of batch) {
      yield [v.sku, v.product.title, v.product.pid ?? "", v.title ?? "", v.barcode ?? "", v.stock, money(v.costPaise), money(v.pricePaise), v.allowBackorder ? "yes" : "no"];
      if (++emitted >= MAX_ROWS) return;
    }
  }
}

async function* discounts(): RowGen {
  yield ["Title", "Method", "Code", "Type", "Value", "Scope", "Min subtotal", "Usage limit", "Used", "Per-customer limit", "Starts", "Ends", "Active"];
  const all = await db.discount.findMany({ orderBy: { createdAt: "desc" }, take: 50_000 });
  for (const d of all) {
    const value = d.type === "PERCENTAGE" ? `${(d.valueBp / 100).toFixed(2)}%` : d.type === "FIXED_AMOUNT" ? money(d.valueBp) : "";
    yield [d.title, d.method, d.code ?? "", d.type, value, d.scope, money(d.minSubtotalPaise), d.usageLimit ?? "", d.usedCount, d.perCustomerLimit ?? "", d.startsAt ?? "", d.endsAt ?? "", d.isActive ? "yes" : "no"];
  }
}

export function exportFilename(kind: ExportKind): string {
  return safeFilename(`${kind}-${new Date().toISOString().slice(0, 10)}.csv`);
}

/** Streams CSV text chunks (UTF-8 BOM first). Rows are fetched in batches so memory stays flat. */
export function exportStream(kind: ExportKind, p: ExportParams): ReadableStream<Uint8Array> {
  const gen: RowGen = kind === "products" ? products(p) : kind === "customers" ? customers() : kind === "orders" ? orders(p) : kind === "inventory" ? inventory() : discounts();
  const enc = new TextEncoder();
  let first = true;
  return new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      try {
        let buf = first ? "﻿" : "";
        first = false;
        for (let i = 0; i < 200; i++) {
          const n = await gen.next();
          if (n.done) {
            if (buf) ctrl.enqueue(enc.encode(buf));
            ctrl.close();
            return;
          }
          buf += csvLine(n.value);
        }
        ctrl.enqueue(enc.encode(buf));
      } catch {
        ctrl.error(new Error("Export failed"));
      }
    },
    async cancel() {
      await gen.return(undefined);
    },
  });
}

export async function countExport(kind: ExportKind): Promise<number> {
  switch (kind) {
    case "products":
      return db.product.count();
    case "customers":
      return db.customer.count();
    case "orders":
      return db.order.count({ where: { status: { not: "DRAFT" } } });
    case "inventory":
      return db.productVariant.count();
    default:
      return db.discount.count();
  }
}
