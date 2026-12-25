"use client";

import type { ReactNode } from "react";
import { Button, Checkbox, Field, Input, Switch, Textarea } from "@/components/ui";
import { PRESETS, emptyValues, type DiscountFormValues } from "@/lib/discounts/schema";
import { CODE_RE } from "@/lib/discounts/code";
import EntityPicker, { type Entity } from "./entity-picker";

export type StepProps = {
  v: DiscountFormValues;
  set: (patch: Partial<DiscountFormValues>) => void;
  err: Record<string, string | undefined>;
  mode: "single" | "batch";
  editing: boolean;
  codeLocked: boolean;
};

const optionCard = (active: boolean) =>
  `flex cursor-pointer flex-col gap-0.5 rounded-xl border p-3 text-left text-sm transition-colors ${
    active ? "border-accent bg-accent-soft ring-1 ring-accent" : "border-border bg-surface hover:border-muted"
  }`;

function Choice({ name, value, active, onSelect, title, children }: { name: string; value: string; active: boolean; onSelect: () => void; title: string; children?: ReactNode }) {
  return (
    <label className={optionCard(active)}>
      <input type="radio" name={name} value={value} checked={active} onChange={onSelect} className="sr-only" />
      <span className="font-medium text-text">{title}</span>
      {children && <span className="text-xs text-muted">{children}</span>}
    </label>
  );
}

const TYPES: { v: DiscountFormValues["type"]; t: string; d: string }[] = [
  { v: "PERCENTAGE", t: "Percentage off", d: "e.g. 10% off the order or selected items" },
  { v: "FIXED_AMOUNT", t: "Fixed amount off", d: "e.g. ₹200 off" },
  { v: "FREE_SHIPPING", t: "Free shipping", d: "Waive the shipping charge" },
  { v: "BUY_X_GET_Y", t: "Buy X get Y", d: "Cheapest items discounted or free" },
];

/** Browser-side sample for the code field (display/convenience; CSPRNG). */
function randomCode(): string {
  const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const b = new Uint32Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, (n) => A[n % A.length]).join("");
}

export function StepType({ v, set, err, mode, editing, codeLocked }: StepProps) {
  return (
    <div className="space-y-5">
      {!editing && (
        <div>
          <p className="mb-2 text-[13px] font-medium">Start from a preset</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" title={p.description} onClick={() => set({ ...emptyValues(), ...p.values })}
                className="rounded-full border border-border bg-surface px-3 py-1 text-xs hover:border-accent hover:text-accent">
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label="Discount name" htmlFor="d-title" required error={err.title} hint="Internal name, shown in reports and on the order.">
        <Input id="d-title" value={v.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} aria-invalid={!!err.title} />
      </Field>
      {mode === "single" && (
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">Method</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Choice name="method" value="CODE" active={v.method === "CODE"} onSelect={() => set({ method: "CODE" })} title="Discount code">Customers enter a code at checkout.</Choice>
            <Choice name="method" value="AUTOMATIC" active={v.method === "AUTOMATIC"} onSelect={() => set({ method: "AUTOMATIC" })} title="Automatic">Applied to qualifying carts without a code.</Choice>
          </div>
        </fieldset>
      )}
      {mode === "single" && v.method === "CODE" && (
        <Field label="Code" htmlFor="d-code" required error={err.code} hint={codeLocked ? "Codes in a generated batch cannot be renamed." : "A-Z, 0-9, - and _. Saved in uppercase."}>
          <div className="flex gap-2">
            <Input id="d-code" value={v.code} disabled={codeLocked} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s/g, "") })} maxLength={40}
              aria-invalid={!!err.code || (!!v.code && !CODE_RE.test(v.code))} className="font-mono uppercase" autoComplete="off" />
            {!codeLocked && <Button type="button" variant="secondary" onClick={() => set({ code: randomCode() })}>Generate</Button>}
          </div>
        </Field>
      )}
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium">Type</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TYPES.map((t) => (
            <Choice key={t.v} name="type" value={t.v} active={v.type === t.v} onSelect={() => set({ type: t.v, ...(t.v === "FREE_SHIPPING" ? { scope: "ALL" as const } : {}) })} title={t.t}>{t.d}</Choice>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export function StepValue({ v, set, err }: StepProps) {
  const setTier = (i: number, patch: Partial<{ min: string; value: string }>) =>
    set({ tiers: v.tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  const pct = v.type === "PERCENTAGE";
  if (v.type === "FREE_SHIPPING") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted">The shipping charge is waived. Add a spend threshold under Requirements (e.g. free shipping over ₹999).</p>
        <Field label="Cap on shipping waived (₹)" htmlFor="d-max" error={err.maxDiscount} hint="Optional. Leave blank to waive the full charge.">
          <Input id="d-max" inputMode="decimal" value={v.maxDiscount} onChange={(e) => set({ maxDiscount: e.target.value })} className="max-w-40" />
        </Field>
      </div>
    );
  }
  if (v.type === "BUY_X_GET_Y") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Customer buys (qty)" htmlFor="d-buy" error={err.buyQty}><Input id="d-buy" inputMode="numeric" value={v.buyQty} onChange={(e) => set({ buyQty: e.target.value })} /></Field>
          <Field label="Customer gets (qty)" htmlFor="d-get" error={err.getQty}><Input id="d-get" inputMode="numeric" value={v.getQty} onChange={(e) => set({ getQty: e.target.value })} /></Field>
          <Field label="Discount on those (%)" htmlFor="d-gp" error={err.getPercent} hint="100 = free"><Input id="d-gp" inputMode="decimal" value={v.getPercent} onChange={(e) => set({ getPercent: e.target.value })} /></Field>
        </div>
        <p className="text-xs text-muted">The cheapest qualifying units are discounted. The offer repeats for every full group in the cart.</p>
        <Field label="Maximum discount (₹)" htmlFor="d-max" error={err.maxDiscount} hint="Optional cap."><Input id="d-max" inputMode="decimal" value={v.maxDiscount} onChange={(e) => set({ maxDiscount: e.target.value })} className="max-w-40" /></Field>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <Field label={pct ? "Percentage off" : "Amount off (₹)"} htmlFor="d-value" required={!v.tiers.length} error={err.value}
        hint={v.tiers.length ? "Base value when no tier is reached (optional)." : pct ? "0.01 to 100" : "Applied once, never more than the eligible subtotal."}>
        <div className="flex items-center gap-2">
          <Input id="d-value" inputMode="decimal" value={v.value} onChange={(e) => set({ value: e.target.value })} className="max-w-40" aria-invalid={!!err.value} />
          <span className="text-sm text-muted">{pct ? "%" : "₹"}</span>
        </div>
      </Field>
      {pct && (
        <Field label="Maximum discount (₹)" htmlFor="d-max" error={err.maxDiscount} hint="Optional cap, e.g. 20% off up to ₹500.">
          <Input id="d-max" inputMode="decimal" value={v.maxDiscount} onChange={(e) => set({ maxDiscount: e.target.value })} className="max-w-40" />
        </Field>
      )}
      {v.type === "FIXED_AMOUNT" && v.scope !== "ALL" && <Switch checked={v.perItem} onChange={(e) => set({ perItem: e.target.checked })} label="Apply the amount to every eligible item (not once per order)" />}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[13px] font-medium">Tiers (spend more, save more)</p>
          {v.tiers.length < 10 && <Button type="button" size="sm" variant="secondary" onClick={() => set({ tiers: [...v.tiers, { min: "", value: "" }] })}>Add tier</Button>}
        </div>
        {err.tiers && <p role="alert" className="mb-2 text-xs text-danger">{err.tiers}</p>}
        {v.tiers.length === 0 && <p className="text-xs text-muted">Optional. When tiers are set, the highest tier reached by the eligible subtotal replaces the value above.</p>}
        {v.tiers.map((t, i) => (
          <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">Spend ₹</span>
            <Input aria-label={`Tier ${i + 1} minimum spend`} inputMode="decimal" value={t.min} onChange={(e) => setTier(i, { min: e.target.value })} className="w-28" aria-invalid={!!err[`tiers.${i}`]} />
            <span className="text-xs text-muted">get {pct ? "" : "₹"}</span>
            <Input aria-label={`Tier ${i + 1} value`} inputMode="decimal" value={t.value} onChange={(e) => setTier(i, { value: e.target.value })} className="w-24" aria-invalid={!!err[`tiers.${i}`]} />
            <span className="text-xs text-muted">{pct ? "% off" : "off"}</span>
            <Button type="button" size="sm" variant="ghost" className="text-danger" onClick={() => set({ tiers: v.tiers.filter((_, j) => j !== i) })} aria-label={`Remove tier ${i + 1}`}>Remove</Button>
            {err[`tiers.${i}`] && <span role="alert" className="text-xs text-danger">{err[`tiers.${i}`]}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StepScope({ v, set, err, products, collections, setProducts, setCollections }: StepProps & {
  products: Entity[]; collections: Entity[]; setProducts: (e: Entity[]) => void; setCollections: (e: Entity[]) => void;
}) {
  if (v.type === "FREE_SHIPPING") return <p className="text-sm text-muted">Free shipping applies to the whole order.</p>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Choice name="scope" value="ALL" active={v.scope === "ALL"} onSelect={() => set({ scope: "ALL" })} title="All products" />
        <Choice name="scope" value="PRODUCTS" active={v.scope === "PRODUCTS"} onSelect={() => set({ scope: "PRODUCTS" })} title="Specific products" />
        <Choice name="scope" value="COLLECTIONS" active={v.scope === "COLLECTIONS"} onSelect={() => set({ scope: "COLLECTIONS" })} title="Specific collections" />
      </div>
      {v.scope === "PRODUCTS" && (
        <>
          <EntityPicker kind="product" label="products" selected={products} onChange={(e) => { setProducts(e); set({ productIds: e.map((x) => x.id) }); }} />
          {err.productIds && <p role="alert" className="text-xs text-danger">{err.productIds}</p>}
        </>
      )}
      {v.scope === "COLLECTIONS" && (
        <>
          <EntityPicker kind="collection" label="collections" selected={collections} onChange={(e) => { setCollections(e); set({ collectionIds: e.map((x) => x.id) }); }} />
          {err.collectionIds && <p role="alert" className="text-xs text-danger">{err.collectionIds}</p>}
        </>
      )}
    </div>
  );
}

export function StepRequirements({ v, set, err }: StepProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Minimum spend (₹)" htmlFor="d-min" error={err.minSubtotal} hint="Measured on the items the discount applies to.">
        <Input id="d-min" inputMode="decimal" value={v.minSubtotal} onChange={(e) => set({ minSubtotal: e.target.value })} />
      </Field>
      <Field label="Minimum quantity" htmlFor="d-minq" error={err.minQuantity} hint="Number of qualifying items.">
        <Input id="d-minq" inputMode="numeric" value={v.minQuantity} onChange={(e) => set({ minQuantity: e.target.value })} />
      </Field>
    </div>
  );
}

export function StepEligibility({ v, set, err }: StepProps) {
  return (
    <div className="space-y-4">
      <Checkbox checked={v.firstOrderOnly} onChange={(e) => set({ firstOrderOnly: e.target.checked })} label="First order only" />
      <Field label="Customer tags" htmlFor="d-tags" error={err.customerTags} hint="Comma separated. Customers need at least one. Blank = everyone."><Input id="d-tags" value={v.customerTags} onChange={(e) => set({ customerTags: e.target.value })} placeholder="vip, wholesale" /></Field>
      <Field label="Specific customer emails" htmlFor="d-emails" error={err.customerEmails} hint="One per line or comma separated (max 500). Blank = everyone."><Textarea id="d-emails" rows={3} value={v.customerEmails} onChange={(e) => set({ customerEmails: e.target.value })} /></Field>
      <Field label="Countries" htmlFor="d-countries" error={err.countries} hint="2-letter codes, e.g. IN, US. Blank = everywhere."><Input id="d-countries" value={v.countries} onChange={(e) => set({ countries: e.target.value.toUpperCase() })} placeholder="IN, AE" /></Field>
    </div>
  );
}

export function StepLimits({ v, set, err, mode }: StepProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label={mode === "batch" ? "Uses per code" : "Total usage limit"} htmlFor="d-ul" error={err.usageLimit} hint={mode === "batch" ? "1 makes every code single-use." : "Blank = unlimited."}>
        <Input id="d-ul" inputMode="numeric" value={v.usageLimit} onChange={(e) => set({ usageLimit: e.target.value })} />
      </Field>
      <Field label="Limit per customer" htmlFor="d-pc" error={err.perCustomerLimit} hint="Requires the customer's email at checkout.">
        <Input id="d-pc" inputMode="numeric" value={v.perCustomerLimit} onChange={(e) => set({ perCustomerLimit: e.target.value })} />
      </Field>
    </div>
  );
}

const toLocal = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocal = (s: string) => (s ? new Date(s).toISOString() : "");

export function StepDates({ v, set, err }: StepProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Start" htmlFor="d-start" error={err.startsAt}><Input id="d-start" type="datetime-local" value={toLocal(v.startsAt)} onChange={(e) => set({ startsAt: fromLocal(e.target.value) })} /></Field>
        <Field label="End" htmlFor="d-end" error={err.endsAt}><Input id="d-end" type="datetime-local" value={toLocal(v.endsAt)} onChange={(e) => set({ endsAt: fromLocal(e.target.value) })} /></Field>
      </div>
      <Switch checked={v.isActive} onChange={(e) => set({ isActive: e.target.checked })} label="Active (uncheck to save as an inactive draft)" />
    </div>
  );
}

export function StepCombinations({ v, set }: StepProps) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Choose which other discounts can apply in the same order. Both discounts must allow each other. If several qualify, the best-value combination is chosen automatically.</p>
      <Checkbox checked={v.combinesWithProduct} onChange={(e) => set({ combinesWithProduct: e.target.checked })} label="Product discounts" />
      <Checkbox checked={v.combinesWithOrder} onChange={(e) => set({ combinesWithOrder: e.target.checked })} label="Order discounts" />
      <Checkbox checked={v.combinesWithShip} onChange={(e) => set({ combinesWithShip: e.target.checked })} label="Shipping discounts" />
    </div>
  );
}
