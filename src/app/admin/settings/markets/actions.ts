"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { countryName } from "@/lib/markets/countries";
import { parseMarketForm, type MarketFormState } from "@/lib/markets/schema";

export type RowResult = { ok?: string; error?: string };

function bust() {
  revalidateTag("markets", "max");
  revalidateTag("products", "max");
  revalidatePath("/admin/settings/markets");
}

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** A country may belong to only ONE active market. Returns human-readable conflicts. */
async function findConflicts(tx: Tx, countries: string[], excludeId?: string): Promise<string[]> {
  const others = await tx.market.findMany({
    where: { isActive: true, countries: { hasSome: countries }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { name: true, countries: true },
  });
  const out: string[] = [];
  for (const o of others) {
    for (const c of o.countries.filter((c) => countries.includes(c))) out.push(`${countryName(c)} is already in "${o.name}"`);
  }
  return out;
}

export async function saveMarket(_prev: MarketFormState, formData: FormData): Promise<MarketFormState> {
  const user = await requirePermission("markets:manage");
  const parsed = parseMarketForm(formData);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    return { error: "Please fix the highlighted fields", fieldErrors };
  }
  const d = parsed.data;
  const bp = Math.round(d.adjustmentPct * 100);

  try {
    const result = await db.$transaction(
      async (tx) => {
        const existing = d.id ? await tx.market.findUnique({ where: { id: d.id } }) : null;
        if (d.id && !existing) return { error: "Market not found" } as const;
        const dupe = await tx.market.findFirst({ where: { handle: d.handle, ...(d.id ? { id: { not: d.id } } : {}) }, select: { id: true } });
        if (dupe) return { fieldErrors: { handle: "Handle already in use" } } as const;

        const primaryExists = (await tx.market.count({ where: { isPrimary: true } })) > 0;
        const isPrimary = existing ? existing.isPrimary : !primaryExists;
        if (isPrimary && !d.isActive) return { error: "The primary market cannot be deactivated. Make another market primary first." } as const;
        if (d.isActive) {
          const conflicts = await findConflicts(tx, d.countries, d.id);
          if (conflicts.length) return { error: `Country conflict: ${conflicts.slice(0, 5).join("; ")}`, fieldErrors: { countries: "Some countries already belong to another active market" } } as const;
        }
        const data = {
          name: d.name,
          handle: d.handle,
          countries: d.countries,
          currency: d.currency,
          isActive: d.isActive,
          includesTax: d.includesTax,
          roundingMode: d.roundingMode,
          // The primary market IS the base: no conversion or adjustment applies.
          fxRate: isPrimary ? 1 : d.fxRate,
          priceAdjustmentBp: isPrimary ? 0 : bp,
        };
        const saved = existing
          ? await tx.market.update({ where: { id: existing.id }, data })
          : await tx.market.create({ data: { ...data, isPrimary } });
        return { id: saved.id, created: !existing } as const;
      },
      { isolationLevel: "Serializable" },
    );
    if ("error" in result || "fieldErrors" in result) return result as MarketFormState;
    await audit(user.id, result.created ? "market.create" : "market.update", { type: "Market", id: result.id }, { handle: d.handle, currency: d.currency, countries: d.countries.length });
    bust();
    if (result.created) redirect(`/admin/settings/markets/${result.id}`);
    return { ok: "Market saved" };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect()
    return { error: "Could not save the market (it may have been changed concurrently). Please retry." };
  }
}

const idSchema = z.string().min(1).max(40);

export async function setPrimaryMarket(id: string): Promise<RowResult> {
  const user = await requirePermission("markets:manage");
  if (!idSchema.safeParse(id).success) return { error: "Invalid market" };
  try {
    const res = await db.$transaction(async (tx) => {
      const m = await tx.market.findUnique({ where: { id } });
      if (!m) return { error: "Market not found" } as RowResult;
      await tx.market.updateMany({ where: { isPrimary: true, id: { not: id } }, data: { isPrimary: false } });
      await tx.market.update({ where: { id }, data: { isPrimary: true, isActive: true, fxRate: 1, priceAdjustmentBp: 0 } });
      return { ok: `${m.name} is now the primary market (base currency ${m.currency}).` } as RowResult;
    });
    if (res.error) return res;
    await audit(user.id, "market.set_primary", { type: "Market", id });
    bust();
    return res;
  } catch {
    return { error: "Could not change the primary market. If its countries overlap another active market, resolve that first." };
  }
}

export async function setMarketActive(id: string, active: boolean): Promise<RowResult> {
  const user = await requirePermission("markets:manage");
  if (!idSchema.safeParse(id).success) return { error: "Invalid market" };
  const res = await db.$transaction(
    async (tx) => {
      const m = await tx.market.findUnique({ where: { id } });
      if (!m) return { error: "Market not found" } as RowResult;
      if (m.isPrimary && !active) return { error: "The primary market cannot be deactivated." } as RowResult;
      if (active) {
        const conflicts = await findConflicts(tx, m.countries, id);
        if (conflicts.length) return { error: `Cannot activate: ${conflicts.slice(0, 3).join("; ")}` } as RowResult;
      }
      await tx.market.update({ where: { id }, data: { isActive: active } });
      return { ok: active ? "Market activated" : "Market deactivated" } as RowResult;
    },
    { isolationLevel: "Serializable" },
  );
  if (res.error) return res;
  await audit(user.id, active ? "market.activate" : "market.deactivate", { type: "Market", id });
  bust();
  return res;
}

export async function deleteMarket(id: string): Promise<RowResult> {
  const user = await requirePermission("markets:manage");
  if (!idSchema.safeParse(id).success) return { error: "Invalid market" };
  const m = await db.market.findUnique({ where: { id }, select: { isPrimary: true, name: true, handle: true } });
  if (!m) return { error: "Market not found" };
  if (m.isPrimary) return { error: "The primary market cannot be deleted. Make another market primary first." };
  await db.market.delete({ where: { id } }); // VariantMarketPrice rows cascade; past orders keep their marketId string
  await audit(user.id, "market.delete", { type: "Market", id }, { handle: m.handle });
  bust();
  return { ok: `Deleted ${m.name}` };
}

/** One-click first market. Only when NO market exists. */
export async function createDefaultIndiaMarket(): Promise<RowResult> {
  const user = await requirePermission("markets:manage");
  try {
    const created = await db.$transaction(
      async (tx) => {
        if ((await tx.market.count()) > 0) return null;
        return tx.market.create({
          data: { name: "India", handle: "india", countries: ["IN"], currency: "INR", isPrimary: true, isActive: true, fxRate: 1, priceAdjustmentBp: 0, roundingMode: "none", includesTax: true },
        });
      },
      { isolationLevel: "Serializable" },
    );
    if (!created) return { error: "Markets already exist." };
    await audit(user.id, "market.create", { type: "Market", id: created.id }, { handle: "india", preset: true });
    bust();
    return { ok: "Created the default India (INR) market." };
  } catch {
    return { error: "Could not create the default market." };
  }
}

// ---------------------------------------------------------------- live FX rate

/** FIXED public endpoint (never user-supplied, so no SSRF surface). Free, key-less ECB-style rates. */
const RATES_ENDPOINT = "https://open.er-api.com/v6/latest/";
const ratesSchema = z.object({ result: z.literal("success"), rates: z.record(z.string(), z.number()) });

export async function fetchLiveRate(target: string): Promise<{ ok: true; rate: number; base: string; asOf: string } | { ok: false; error: string }> {
  const user = await requirePermission("markets:manage");
  if (!/^[A-Za-z]{3}$/.test(target)) return { ok: false, error: "Choose a valid currency first." };
  if (!(await limitBy("market-fx", user.id, 20, 60))) return { ok: false, error: "Too many lookups. Wait a minute and retry." };
  const primary = await db.market.findFirst({ where: { isPrimary: true }, select: { currency: true } });
  const base = (primary?.currency ?? "INR").toUpperCase();
  const t = target.toUpperCase();
  if (t === base) return { ok: true, rate: 1, base, asOf: new Date().toISOString() };
  try {
    const res = await fetch(`${RATES_ENDPOINT}${base}`, { signal: AbortSignal.timeout(6000), cache: "no-store", headers: { accept: "application/json" }, redirect: "error" });
    if (!res.ok) return { ok: false, error: `Rates service returned ${res.status}. Enter the rate manually.` };
    const text = await res.text();
    if (text.length > 200_000) return { ok: false, error: "Unexpected rates response." };
    const parsed = ratesSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return { ok: false, error: "Unexpected rates response. Enter the rate manually." };
    const rate = parsed.data.rates[t];
    if (!rate || !Number.isFinite(rate) || rate <= 0) return { ok: false, error: `No live rate available for ${t}.` };
    return { ok: true, rate, base, asOf: new Date().toISOString() };
  } catch {
    return { ok: false, error: "Could not reach the rates service. Enter the rate manually." };
  }
}
