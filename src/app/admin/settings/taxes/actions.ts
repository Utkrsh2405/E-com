"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { toMinor, formatMinor, BASE_CURRENCY } from "@/lib/shipping/money";
import { computeTax } from "@/lib/tax/engine";
import { getOriginState, invalidateTaxContext, loadTaxRules } from "@/lib/tax/load";
import { GST_PRESETS, bpFromPct } from "@/lib/tax/presets";
import { pctToBp, taxRuleSchema, taxTestSchema, type FormState } from "@/lib/tax/schema";

const bust = () => {
  invalidateTaxContext();
  revalidatePath("/admin/settings/taxes");
};

export async function saveTaxRule(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requirePermission("taxes:manage");
  const p = taxRuleSchema.safeParse({
    id: fd.get("id") || undefined,
    name: fd.get("name"),
    country: fd.get("country"),
    state: fd.get("state") ?? "",
    ratePct: fd.get("ratePct") ?? "",
    inclusive: fd.get("inclusive") === "on",
    hsnPrefix: fd.get("hsnPrefix") ?? "",
    productType: fd.get("productType") ?? "",
    isActive: fd.get("isActive") === "on",
  });
  if (!p.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of p.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    return { error: "Please fix the highlighted fields", fieldErrors };
  }
  const d = p.data;
  const data = {
    name: d.name,
    country: d.country,
    state: d.state || null,
    rateBp: pctToBp(d.ratePct)!,
    inclusive: d.inclusive,
    hsnPrefix: d.hsnPrefix || null,
    productType: d.productType || null,
    isActive: d.isActive,
  };
  if (d.id) {
    const hit = await db.taxRule.updateMany({ where: { id: d.id }, data });
    if (!hit.count) return { error: "Rule not found" };
    await audit(user.id, "tax.rule.update", { type: "TaxRule", id: d.id }, { name: d.name });
  } else {
    const last = await db.taxRule.aggregate({ _max: { position: true } });
    const r = await db.taxRule.create({ data: { ...data, position: (last._max.position ?? -1) + 1 } });
    await audit(user.id, "tax.rule.create", { type: "TaxRule", id: r.id }, { name: d.name });
  }
  bust();
  return { ok: "Tax rule saved" };
}

export async function deleteTaxRule(fd: FormData): Promise<void> {
  const user = await requirePermission("taxes:manage");
  const id = z.string().min(1).max(40).parse(fd.get("id"));
  await db.taxRule.deleteMany({ where: { id } });
  await audit(user.id, "tax.rule.delete", { type: "TaxRule", id });
  bust();
}

export async function toggleTaxRule(fd: FormData): Promise<void> {
  const user = await requirePermission("taxes:manage");
  const id = z.string().min(1).max(40).parse(fd.get("id"));
  const active = fd.get("active") === "1";
  await db.taxRule.updateMany({ where: { id }, data: { isActive: active } });
  await audit(user.id, "tax.rule.toggle", { type: "TaxRule", id }, { active });
  bust();
}

/** Adds the standard India GST slab rule (inclusive, country-wide) if it does not exist yet. */
export async function applyGstPreset(fd: FormData): Promise<void> {
  const user = await requirePermission("taxes:manage");
  const rate = z.coerce.number().parse(fd.get("rate"));
  const preset = GST_PRESETS.find((g) => g.rate === rate);
  if (!preset) return;
  const exists = await db.taxRule.findFirst({ where: { country: "IN", state: null, hsnPrefix: null, rateBp: bpFromPct(rate) } });
  if (exists) return;
  const last = await db.taxRule.aggregate({ _max: { position: true } });
  const r = await db.taxRule.create({
    data: { name: preset.label, country: "IN", rateBp: bpFromPct(rate), inclusive: true, isActive: true, position: (last._max.position ?? -1) + 1 },
  });
  await audit(user.id, "tax.preset.apply", { type: "TaxRule", id: r.id }, { rate });
  bust();
}

export type TaxTestState =
  | {
      error?: string;
      result?: { tax: string; exTax: string; total: string; breakdown: { name: string; ratePct: number; amount: string }[]; split: string };
    }
  | undefined;

export async function testTax(_prev: TaxTestState, fd: FormData): Promise<TaxTestState> {
  const user = await requirePermission("taxes:manage");
  if (!(await limitBy("tax-test", user.id, 60, 60))) return { error: "Too many tests, wait a minute." };
  const p = taxTestSchema.safeParse({
    country: fd.get("country"),
    state: fd.get("state") ?? "",
    hsn: fd.get("hsn") ?? "",
    productType: fd.get("productType") ?? "",
    price: fd.get("price") ?? "",
    quantity: fd.get("quantity") ?? "1",
    shipping: fd.get("shipping") ?? "0",
    mode: fd.get("mode") ?? "rule",
  });
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Invalid input" };
  const d = p.data;
  const unit = toMinor(d.price, BASE_CURRENCY);
  const ship = toMinor(d.shipping || "0", BASE_CURRENCY);
  if (unit == null || ship == null) return { error: "Amounts must be positive numbers" };
  const [rules, origin] = await Promise.all([loadTaxRules(), getOriginState()]);
  const r = computeTax(
    {
      lines: [{ unitPaise: unit, quantity: d.quantity, hsnCode: d.hsn || null, productType: d.productType || null }],
      shippingPaise: ship,
      country: d.country,
      state: d.state || null,
      pricesIncludeTax: d.mode === "rule" ? undefined : d.mode === "inclusive",
    },
    rules,
    origin,
  );
  return {
    result: {
      tax: formatMinor(r.taxPaise, BASE_CURRENCY),
      exTax: formatMinor(r.totalExTax, BASE_CURRENCY),
      total: formatMinor(r.totalExTax + r.taxPaise, BASE_CURRENCY),
      breakdown: r.breakdown.map((b) => ({ name: b.name, ratePct: b.ratePct, amount: formatMinor(b.amountPaise, BASE_CURRENCY) })),
      split: d.country === "IN" ? `Store origin: ${origin}` : "",
    },
  };
}
