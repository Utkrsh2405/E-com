"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/markets/pricing";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { getShippingOptions } from "@/lib/shipping/rates";
import { isValidPincode } from "@/lib/shipping/pincode";
import { getShopPricing, priceVariant } from "./pricing";
import { etaDateRange } from "./variant-select";

export type DeliveryOption = { name: string; price: string; free: boolean; eta: string | null; range: string | null; cod: boolean };
export type DeliveryResult = { ok: boolean; message?: string; country?: string; options: DeliveryOption[] };

const schema = z.object({
  variantId: z.string().min(1).max(64),
  qty: z.number().int().min(1).max(99).default(1),
  postalCode: z.string().trim().max(12).regex(/^[A-Za-z0-9 -]*$/).optional(),
});

const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Estimated shipping + delivery window for one variant, using DB prices (never client totals) and the detected country. */
export async function estimateDelivery(input: { variantId: string; qty?: number; postalCode?: string }): Promise<DeliveryResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter a valid postal code.", options: [] };
  if (!(await limitBy("delivery:est", clientIp(await headers()), 40, 60))) return { ok: false, message: "Too many checks. Try again in a minute.", options: [] };
  const { variantId, qty, postalCode } = parsed.data;
  const pc = postalCode?.trim() || undefined;

  const sp = await getShopPricing();
  if (sp.country === "IN" && pc && !isValidPincode(pc)) return { ok: false, message: "Enter a valid 6-digit PIN code.", options: [] };

  const v = await db.productVariant.findFirst({
    where: { id: variantId, product: { status: "ACTIVE" } },
    select: { id: true, pricePaise: true, comparePaise: true, weightGrams: true, product: { select: { weightGrams: true, requiresShipping: true } } },
  });
  if (!v) return { ok: false, message: "This item is unavailable.", options: [] };
  if (!v.product.requiresShipping) return { ok: true, message: "This item does not need shipping.", country: sp.country, options: [] };

  const unit = priceVariant(sp, v).pricePaise;
  let options;
  try {
    options = await getShippingOptions({
      country: sp.country,
      postalCode: pc ?? null,
      subtotalPaise: unit * qty,
      weightGrams: (v.weightGrams ?? v.product.weightGrams ?? 0) * qty,
      currency: sp.currency,
    });
  } catch {
    return { ok: false, message: "Shipping estimates are unavailable right now.", options: [] };
  }
  if (!options.length) return { ok: true, message: `We do not ship to ${sp.country}${pc ? ` (${pc})` : ""} yet.`, country: sp.country, options: [] };
  const now = new Date();
  return {
    ok: true,
    country: sp.country,
    options: options.slice(0, 4).map((o) => {
      const r = etaDateRange(o.etaText, now);
      return {
        name: o.name,
        price: o.free ? "Free" : formatMoney(o.pricePaise, sp.currency),
        free: o.free,
        eta: o.etaText,
        range: r ? (fmtDate(r.from) === fmtDate(r.to) ? fmtDate(r.from) : `${fmtDate(r.from)} - ${fmtDate(r.to)}`) : null,
        cod: o.codAvailable,
      };
    }),
  };
}
