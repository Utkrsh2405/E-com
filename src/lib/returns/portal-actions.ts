"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/guard";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mail";
import { getSetting } from "@/lib/settings/store";
import { appendTimeline } from "@/lib/orders/timeline";
import { returnEmail } from "@/lib/orders/emails";
import { getStoreProfile } from "@/lib/orders/store-profile";
import { formatMoney } from "@/lib/markets/pricing";
import {
  checkEligibility, OPEN_STATUSES, parseReturnWindowDays, RETURN_REASONS, remainingQuantities, validateSelection, type Eligibility,
} from "./eligibility";
import { LOOKUP_FAILED, parseOrderNumber, verifyOrderLookup } from "./lookup";

export type PortalItem = { orderItemId: string; title: string; sku: string; remaining: number; unit: string };
export type PortalOrder = {
  number: number;
  windowDays: number;
  eligibility: Eligibility;
  items: PortalItem[];
  existing: { status: string; createdAt: string }[];
};
export type LookupResult = { ok: true; order: PortalOrder } | { ok: false; error: string };

const THROTTLED = "Too many attempts. Please wait a few minutes and try again.";

async function throttle(number: unknown): Promise<boolean> {
  const ip = clientIp(await headers());
  const n = parseOrderNumber(number) ?? 0;
  const [a, b] = await Promise.all([limitBy("returns-ip", ip, 20, 600), limitBy("returns-order", String(n), 10, 600)]);
  return a && b;
}

async function loadVerified(number: unknown, email: unknown) {
  const v = await verifyOrderLookup(async (n) => {
    const o = await db.order.findUnique({ where: { number: n }, select: { id: true, status: true, customer: { select: { email: true } } } });
    // Drafts are internal; treat as missing.
    return o && o.status !== "DRAFT" ? { id: o.id, customerEmail: o.customer?.email ?? null } : null;
  }, number, email);
  if (!v.ok) return v;
  const order = await db.order.findUnique({
    where: { id: v.orderId },
    select: {
      id: true, number: true, status: true, currency: true, createdAt: true, updatedAt: true, timeline: true, subtotalPaise: true, discountPaise: true,
      items: { select: { id: true, title: true, sku: true, quantity: true, pricePaise: true } },
      returns: { select: { status: true, items: true, createdAt: true }, orderBy: { createdAt: "desc" } },
      customer: { select: { email: true } },
    },
  });
  if (!order) return { ok: false as const, error: LOOKUP_FAILED };
  return { ok: true as const, order };
}

const lookupSchema = z.object({ number: z.string().max(12), email: z.string().max(254) });

export async function lookupReturnableOrder(input: { number: string; email: string }): Promise<LookupResult> {
  const p = lookupSchema.safeParse(input);
  if (!p.success) return { ok: false, error: LOOKUP_FAILED };
  if (!(await throttle(p.data.number))) return { ok: false, error: THROTTLED };
  const r = await loadVerified(p.data.number, p.data.email);
  if (!r.ok) return r;
  const { order } = r;
  const windowDays = await getSetting("checkout-config", parseReturnWindowDays, 14);
  const remaining = remainingQuantities(order.items, order.returns);
  const left = [...remaining.values()].reduce((a, b) => a + b, 0);
  return {
    ok: true,
    order: {
      number: order.number,
      windowDays,
      eligibility: checkEligibility(order, windowDays, left),
      items: order.items.map((i) => ({ orderItemId: i.id, title: i.title, sku: i.sku, remaining: remaining.get(i.id) ?? 0, unit: formatMoney(i.pricePaise, order.currency) })),
      existing: order.returns.map((x) => ({ status: x.status, createdAt: x.createdAt.toISOString() })),
    },
  };
}

const submitSchema = z.object({
  number: z.string().max(12),
  email: z.string().max(254),
  reason: z.enum(RETURN_REASONS),
  comment: z.string().trim().max(500).optional(),
  items: z.array(z.object({ orderItemId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(9999) })).min(1).max(50),
});

export async function submitReturnRequest(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const p = submitSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Please choose items and a reason." };
  if (!(await throttle(p.data.number))) return { ok: false, error: THROTTLED };
  // Re-verify on EVERY submit: nothing from the lookup step is trusted.
  const r = await loadVerified(p.data.number, p.data.email);
  if (!r.ok) return r;
  const { order } = r;
  const windowDays = await getSetting("checkout-config", parseReturnWindowDays, 14);

  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${order.id} FOR UPDATE`;
    const returns = await tx.returnRequest.findMany({ where: { orderId: order.id }, select: { status: true, items: true } });
    if (returns.filter((x) => (OPEN_STATUSES as readonly string[]).includes(x.status)).length >= 3) return { ok: false as const, error: "This order already has several open return requests." };
    const remaining = remainingQuantities(order.items, returns);
    const elig = checkEligibility(order, windowDays, [...remaining.values()].reduce((a, b) => a + b, 0));
    if (!elig.ok) {
      return { ok: false as const, error: elig.reason === "window" ? `The ${windowDays}-day return window has closed for this order.` : elig.reason === "status" ? "This order is not eligible for returns yet." : "Every item on this order is already in a return request." };
    }
    const sel = validateSelection(p.data.items, remaining);
    if (!sel.ok) return sel;
    const created = await tx.returnRequest.create({
      data: { orderId: order.id, reason: p.data.comment ? `${p.data.reason}: ${p.data.comment}` : p.data.reason, items: sel.items },
      select: { id: true },
    });
    await appendTimeline(order.id, { by: null, type: "return", text: `Customer requested a return (${p.data.reason})`, ref: created.id }, tx);
    return { ok: true as const, id: created.id };
  });
  if (!result.ok) return result;

  await audit(null, "return.request", { type: "ReturnRequest", id: result.id }, { orderId: order.id });
  if (order.customer?.email) {
    const store = await getStoreProfile();
    await sendMail({ to: order.customer.email, ...returnEmail("requested", { number: order.number, storeName: store.name }) }).catch(() => undefined);
  }
  return { ok: true };
}
