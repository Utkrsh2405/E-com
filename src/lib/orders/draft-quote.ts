import { db } from "@/lib/db";
import { evaluateDiscounts } from "@/lib/discounts/engine";
import { getShippingOptions } from "@/lib/shipping/rates";
import { calculateTaxAsync } from "@/lib/tax/calc";
import { getPrimaryMarket, isSyntheticMarket } from "@/lib/markets";
import { netLineAmounts, type Totals } from "@/lib/checkout/totals";
import { assembleDraftTotals, manualDiscountPaise, overrideProblems, type DraftInput } from "./draft-calc";

export type QuoteLine = {
  key: string;
  variantId: string | null;
  productId: string | null;
  title: string;
  sku: string;
  unitPaise: number;
  basePaise: number | null;
  quantity: number;
  stock: number | null;
  tracked: boolean;
  allowBackorder: boolean;
  custom: boolean;
};

export type DraftQuote = {
  ok: true;
  currency: string;
  marketId: string | null;
  pricesIncludeTax: boolean;
  lines: QuoteLine[];
  totals: Totals;
  manualDiscountPaise: number;
  applied: { discountId: string; code: string | null; title: string; amountPaise: number; target: string }[];
  rejected: { code: string; reason: string }[];
  shippingOptions: { rateId: string; name: string; pricePaise: number; free: boolean; etaText: string | null; codAvailable: boolean }[];
  shippingName: string | null;
  taxBreakdown: { name: string; ratePct: number; amountPaise: number }[];
  warnings: string[];
};
export type DraftQuoteError = { ok: false; error: string };

/**
 * Server-side recomputation of a draft. Never trusts client prices: base prices come from the DB; overrides are
 * accepted only when a reason is supplied (staff-authored, audited by the caller).
 */
export async function quoteDraft(input: DraftInput): Promise<DraftQuote | DraftQuoteError> {
  const primary = await getPrimaryMarket();
  const currency = primary.currency;
  const pricesIncludeTax = primary.includesTax;

  const ids = [...new Set(input.lines.map((l) => l.variantId))];
  const variants = ids.length
    ? await db.productVariant.findMany({
        where: { id: { in: ids } },
        select: {
          id: true, sku: true, title: true, pricePaise: true, stock: true, allowBackorder: true, weightGrams: true,
          product: {
            select: {
              id: true, title: true, status: true, weightGrams: true, requiresShipping: true, trackInventory: true, hsnCode: true, productType: true,
              collections: { select: { collectionId: true } },
            },
          },
        },
      })
    : [];
  const byId = new Map(variants.map((v) => [v.id, v]));
  for (const id of ids) if (!byId.has(id)) return { ok: false, error: "A product in this draft no longer exists. Remove it and retry." };
  const problem = overrideProblems(input.lines, new Map(variants.map((v) => [v.id, v.pricePaise])));
  if (problem) return { ok: false, error: problem };

  const warnings: string[] = [];
  const lines: QuoteLine[] = [];
  let weightGrams = 0;
  let needsShipping = false;
  for (const [i, l] of input.lines.entries()) {
    const v = byId.get(l.variantId)!;
    if (v.product.status === "ARCHIVED") return { ok: false, error: `"${v.product.title}" is archived.` };
    const tracked = v.product.trackInventory;
    if (tracked && !v.allowBackorder && v.stock < l.quantity) warnings.push(`Only ${Math.max(0, v.stock)} of ${v.sku} in stock (${l.quantity} requested).`);
    weightGrams += (v.weightGrams ?? v.product.weightGrams ?? 0) * l.quantity;
    if (v.product.requiresShipping) needsShipping = true;
    lines.push({
      key: `v${i}`,
      variantId: v.id,
      productId: v.product.id,
      title: v.title ? `${v.product.title} - ${v.title}` : v.product.title,
      sku: v.sku,
      unitPaise: l.overridePaise ?? v.pricePaise,
      basePaise: v.pricePaise,
      quantity: l.quantity,
      stock: v.stock,
      tracked,
      allowBackorder: v.allowBackorder,
      custom: false,
    });
  }
  for (const [i, c] of input.customLines.entries()) {
    needsShipping = true;
    lines.push({ key: `c${i}`, variantId: null, productId: null, title: c.title, sku: "CUSTOM", unitPaise: c.unitPaise, basePaise: null, quantity: c.quantity, stock: null, tracked: false, allowBackorder: false, custom: true });
  }

  const subtotal = lines.reduce((s, l) => s + l.unitPaise * l.quantity, 0);
  const country = input.address.country || "IN";

  // Customer context for discount eligibility.
  let customerEmail = input.customer.email ?? null;
  let customerTags: string[] = [];
  let isFirstOrder = true;
  if (input.customer.id) {
    const c = await db.customer.findUnique({ where: { id: input.customer.id }, select: { email: true, tags: true, _count: { select: { orders: { where: { status: { in: ["PAID", "FULFILLED", "PENDING"] } } } } } } });
    if (!c) return { ok: false, error: "Selected customer no longer exists." };
    customerEmail = c.email;
    customerTags = c.tags;
    isFirstOrder = c._count.orders === 0;
  }

  // Shipping (server decides the price for catalogue rates).
  let shippingPaise = 0;
  let shippingName: string | null = null;
  let options: DraftQuote["shippingOptions"] = [];
  if (needsShipping) {
    try {
      const all = await getShippingOptions({
        country, state: input.address.state || null, postalCode: input.address.postalCode || null,
        subtotalPaise: subtotal, weightGrams, currency,
      });
      options = all.map((o) => ({ rateId: o.rateId, name: o.name, pricePaise: o.pricePaise, free: o.free, etaText: o.etaText, codAvailable: o.codAvailable }));
    } catch {
      warnings.push("Shipping rates could not be loaded; use a custom shipping amount.");
    }
    if (input.shipping.mode === "rate") {
      const rateId = input.shipping.rateId;
      const o = options.find((x) => x.rateId === rateId);
      if (o) {
        shippingPaise = o.pricePaise;
        shippingName = o.name;
      } else {
        warnings.push("The selected shipping rate is not available for this address and cart. Choose another.");
      }
    } else if (input.shipping.mode === "custom") {
      shippingPaise = input.shipping.pricePaise;
      shippingName = input.shipping.name;
    }
  }

  // Discounts: manual first, then code (engine works on catalogue lines only).
  const manual = manualDiscountPaise(input.manualDiscount, subtotal);
  let codeDiscount = 0;
  let shippingDiscount = 0;
  let applied: DraftQuote["applied"] = [];
  let rejected: DraftQuote["rejected"] = [];
  const catalogue = lines.filter((l) => !l.custom);
  if (input.code && catalogue.length) {
    const collections = new Map(variants.map((v) => [v.id, v.product.collections.map((c) => c.collectionId)]));
    const res = await evaluateDiscounts({
      lines: catalogue.map((l) => ({ variantId: l.variantId!, productId: l.productId!, collectionIds: collections.get(l.variantId!) ?? [], unitPaise: l.unitPaise, quantity: l.quantity })),
      subtotalPaise: subtotal,
      shippingPaise,
      customerEmail,
      customerTags,
      country,
      codes: [input.code],
      isFirstOrder,
    });
    codeDiscount = res.orderDiscountPaise;
    shippingDiscount = res.shippingDiscountPaise;
    applied = res.applied.map((a) => ({ discountId: a.discountId, code: a.code, title: a.title, amountPaise: a.amountPaise, target: a.target }));
    rejected = res.rejected;
  }
  const orderDiscount = Math.min(subtotal, manual + codeDiscount);

  // Tax on NET line amounts.
  const calcLines = lines.map((l) => ({ id: l.key, unitPaise: l.unitPaise, qty: l.quantity }));
  const net = netLineAmounts(calcLines, {}, orderDiscount).net;
  const taxLines = lines.map((l, i) => {
    const v = l.variantId ? byId.get(l.variantId) : null;
    return { unitPaise: net[i], quantity: 1, hsnCode: v?.product.hsnCode ?? null, productType: v?.product.productType ?? null };
  });
  let taxPaise = 0;
  let taxBreakdown: DraftQuote["taxBreakdown"] = [];
  try {
    const t = await calculateTaxAsync({ lines: taxLines, shippingPaise: Math.max(0, shippingPaise - shippingDiscount), country, state: input.address.state || null, pricesIncludeTax });
    taxPaise = t.taxPaise;
    taxBreakdown = t.breakdown;
  } catch {
    warnings.push("Tax could not be calculated; totals exclude tax.");
  }

  const totals = assembleDraftTotals({ lines: calcLines, orderDiscountPaise: orderDiscount, shippingPaise, shippingDiscountPaise: shippingDiscount, taxPaise, pricesIncludeTax });
  return {
    ok: true, currency, marketId: isSyntheticMarket(primary) ? null : primary.id, pricesIncludeTax, lines, totals,
    manualDiscountPaise: manual, applied, rejected, shippingOptions: options, shippingName, taxBreakdown, warnings,
  };
}
