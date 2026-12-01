"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { z } from "zod";
import { getShippingOptions } from "@/lib/shipping/rates";
import { formatMinor, toMinor, BASE_CURRENCY } from "@/lib/shipping/money";
import { lookupState } from "@/lib/shipping/pincode";
import { PRESETS } from "@/lib/shipping/presets";
import { rateFormSchema, testerSchema, toRateData, zoneSchema, type FormState } from "@/lib/shipping/schema";

const bust = () => revalidatePath("/admin/settings/shipping");

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}

const parseJsonArray = (v: FormDataEntryValue | null): unknown => {
  try {
    const x = JSON.parse(String(v ?? "[]"));
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
};

export async function saveZone(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requirePermission("shipping:manage");
  const parsed = zoneSchema.safeParse({
    id: fd.get("id") || undefined,
    name: fd.get("name"),
    countries: parseJsonArray(fd.get("countries")),
    states: parseJsonArray(fd.get("states")),
    isActive: fd.get("isActive") === "on",
  });
  if (!parsed.success) return { error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error.issues) };
  const d = parsed.data;
  if (d.id) {
    const hit = await db.shippingZone.updateMany({ where: { id: d.id }, data: { name: d.name, countries: d.countries, states: d.states, isActive: d.isActive } });
    if (!hit.count) return { error: "Zone not found" };
    await audit(user.id, "shipping.zone.update", { type: "ShippingZone", id: d.id }, { name: d.name });
  } else {
    const last = await db.shippingZone.aggregate({ _max: { position: true } });
    const z = await db.shippingZone.create({ data: { name: d.name, countries: d.countries, states: d.states, isActive: d.isActive, position: (last._max.position ?? -1) + 1 } });
    await audit(user.id, "shipping.zone.create", { type: "ShippingZone", id: z.id }, { name: d.name });
  }
  bust();
  return { ok: "Zone saved" };
}

export async function deleteZone(fd: FormData): Promise<void> {
  const user = await requirePermission("shipping:manage");
  const id = z.string().min(1).max(40).parse(fd.get("id"));
  await db.shippingZone.deleteMany({ where: { id } });
  await audit(user.id, "shipping.zone.delete", { type: "ShippingZone", id });
  bust();
}

export async function saveRate(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requirePermission("shipping:manage");
  const raw = Object.fromEntries(fd.entries());
  const parsed = rateFormSchema.safeParse({
    ...raw,
    codAvailable: fd.get("codAvailable") === "on",
    isActive: fd.get("isActive") === "on",
  });
  if (!parsed.success) return { error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error.issues) };
  const conv = toRateData(parsed.data);
  if (!conv.data) return { error: "Please fix the highlighted fields", fieldErrors: conv.fieldErrors };
  const { id, zoneId, ...data } = conv.data;
  const zone = await db.shippingZone.findUnique({ where: { id: zoneId }, select: { id: true } });
  if (!zone) return { error: "Zone not found" };
  if (id) {
    const hit = await db.shippingRate.updateMany({ where: { id, zoneId }, data });
    if (!hit.count) return { error: "Rate not found" };
    await audit(user.id, "shipping.rate.update", { type: "ShippingRate", id }, { name: data.name, type: data.type });
  } else {
    const last = await db.shippingRate.aggregate({ where: { zoneId }, _max: { position: true } });
    const r = await db.shippingRate.create({ data: { ...data, zoneId, position: (last._max.position ?? -1) + 1 } });
    await audit(user.id, "shipping.rate.create", { type: "ShippingRate", id: r.id }, { name: data.name, type: data.type });
  }
  bust();
  return { ok: "Rate saved" };
}

export async function deleteRate(fd: FormData): Promise<void> {
  const user = await requirePermission("shipping:manage");
  const id = z.string().min(1).max(40).parse(fd.get("id"));
  await db.shippingRate.deleteMany({ where: { id } });
  await audit(user.id, "shipping.rate.delete", { type: "ShippingRate", id });
  bust();
}

export async function toggleRate(fd: FormData): Promise<void> {
  const user = await requirePermission("shipping:manage");
  const id = z.string().min(1).max(40).parse(fd.get("id"));
  const active = fd.get("active") === "1";
  await db.shippingRate.updateMany({ where: { id }, data: { isActive: active } });
  await audit(user.id, "shipping.rate.toggle", { type: "ShippingRate", id }, { active });
  bust();
}

export async function toggleZone(fd: FormData): Promise<void> {
  const user = await requirePermission("shipping:manage");
  const id = z.string().min(1).max(40).parse(fd.get("id"));
  const active = fd.get("active") === "1";
  await db.shippingZone.updateMany({ where: { id }, data: { isActive: active } });
  await audit(user.id, "shipping.zone.toggle", { type: "ShippingZone", id }, { active });
  bust();
}

/** Drag-sort: persists the order of rates within one zone (ids must all belong to the zone). */
export async function reorderRates(zoneId: string, orderedIds: string[]): Promise<{ ok: boolean }> {
  const user = await requirePermission("shipping:manage");
  const ids = z.array(z.string().min(1).max(40)).max(200).parse(orderedIds);
  const zid = z.string().min(1).max(40).parse(zoneId);
  const owned = await db.shippingRate.findMany({ where: { zoneId: zid, id: { in: ids } }, select: { id: true } });
  const ok = new Set(owned.map((r) => r.id));
  const list = ids.filter((i) => ok.has(i));
  await db.$transaction(list.map((id, position) => db.shippingRate.update({ where: { id }, data: { position } })));
  await audit(user.id, "shipping.rate.reorder", { type: "ShippingZone", id: zid }, { count: list.length });
  bust();
  return { ok: true };
}

export async function reorderZones(orderedIds: string[]): Promise<{ ok: boolean }> {
  const user = await requirePermission("shipping:manage");
  const ids = z.array(z.string().min(1).max(40)).max(200).parse(orderedIds);
  await db.$transaction(ids.map((id, position) => db.shippingZone.updateMany({ where: { id }, data: { position } })));
  await audit(user.id, "shipping.zone.reorder", undefined, { count: ids.length });
  bust();
  return { ok: true };
}

export async function applyPreset(fd: FormData): Promise<void> {
  const user = await requirePermission("shipping:manage");
  const key = z.string().max(40).parse(fd.get("preset"));
  const preset = PRESETS.find((p) => p.key === key);
  if (!preset) return;
  const exists = await db.shippingZone.findFirst({ where: { name: preset.zone.name }, select: { id: true } });
  if (exists) return;
  const last = await db.shippingZone.aggregate({ _max: { position: true } });
  const created = await db.shippingZone.create({
    data: {
      name: preset.zone.name,
      countries: preset.zone.countries,
      states: [],
      position: (last._max.position ?? -1) + 1,
      rates: { create: preset.rates.map((r, i) => ({ ...r, position: i })) },
    },
  });
  await audit(user.id, "shipping.preset.apply", { type: "ShippingZone", id: created.id }, { preset: key });
  bust();
}

export type TesterState =
  | { error?: string; options?: { name: string; price: string; free: boolean; eta: string | null; cod: string; zone: string; type: string }[]; detectedState?: string | null }
  | undefined;

/** Admin-only simulator: runs the exact engine the storefront uses. Rate-limited per admin. */
export async function testRates(_prev: TesterState, fd: FormData): Promise<TesterState> {
  const user = await requirePermission("shipping:manage");
  if (!(await limitBy("ship-test", user.id + clientIp(await headers()), 60, 60))) return { error: "Too many tests, wait a minute." };
  const p = testerSchema.safeParse({
    country: fd.get("country"),
    state: fd.get("state") ?? "",
    postalCode: fd.get("postalCode") ?? "",
    subtotal: fd.get("subtotal") ?? "0",
    weightGrams: fd.get("weightGrams") ?? "0",
    cod: fd.get("cod") === "on",
  });
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Invalid input" };
  const d = p.data;
  const subtotalPaise = toMinor(d.subtotal || "0", BASE_CURRENCY);
  if (subtotalPaise == null) return { error: "Subtotal must be a positive amount" };
  const detected = d.country === "IN" && !d.state && d.postalCode ? lookupState(d.postalCode) : null;
  const opts = await getShippingOptions({
    country: d.country,
    state: d.state || null,
    postalCode: d.postalCode || null,
    subtotalPaise,
    weightGrams: d.weightGrams,
    currency: BASE_CURRENCY,
    cod: d.cod,
  });
  return {
    detectedState: detected,
    options: opts.map((o) => ({
      name: o.name,
      price: o.free ? "Free" : formatMinor(o.pricePaise, o.currency),
      free: o.free,
      eta: o.etaText,
      cod: o.codAvailable ? (o.codFeePaise ? `COD +${formatMinor(o.codFeePaise, o.currency)}` : "COD ok") : "No COD",
      zone: o.zoneName,
      type: o.type,
    })),
  };
}
