import { getSetting } from "@/lib/settings/store";

export type StoreProfile = { name: string; address: string[]; gstin: string; email: string; phone: string };

const s = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Defensive parser: the settings owner may store the address as a string or an object. */
export function parseStoreProfile(v: unknown): StoreProfile {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  let address: string[] = [];
  const a = o.address;
  if (typeof a === "string") address = a.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6);
  else if (a && typeof a === "object") {
    const r = a as Record<string, unknown>;
    address = [s(r.line1), s(r.line2), [s(r.city), s(r.state), s(r.postalCode)].filter(Boolean).join(", "), s(r.country)].filter(Boolean);
  }
  return {
    name: s(o.name) || s(o.legalName) || s(o.storeName) || "Store",
    address,
    gstin: s(o.gstin, 20) || s(o.gstNumber, 20),
    email: s(o.email) || s(o.supportEmail),
    phone: s(o.phone, 30),
  };
}

export const getStoreProfile = () => getSetting("store-profile", parseStoreProfile, parseStoreProfile(null));
