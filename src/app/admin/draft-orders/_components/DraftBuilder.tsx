"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/ui";
import { formatMoney, minorToMajorString, parseMajor } from "@/lib/markets/pricing";
import { quoteDraftAction, saveDraftAction, searchCustomersAction, searchVariantsAction, type CustomerHit, type VariantHit } from "@/lib/orders/draft-actions";
import type { DraftQuote } from "@/lib/orders/draft-quote";

export type BuilderLine = { variantId: string; title: string; sku: string; quantity: number; basePaise: number | null; price: string; reason: string };
export type BuilderCustomLine = { title: string; price: string; quantity: number };
export type BuilderState = {
  customer: { id?: string; label: string; email: string; name: string; phone: string };
  lines: BuilderLine[];
  customLines: BuilderCustomLine[];
  discountType: "none" | "percent" | "fixed";
  discountValue: string;
  discountReason: string;
  code: string;
  shipping: { mode: "none" | "rate" | "custom"; rateId: string; name: string; price: string };
  address: { name: string; phone: string; line1: string; line2: string; city: string; state: string; postalCode: string; country: string };
  notes: string;
  tags: string;
};

export const EMPTY_STATE: BuilderState = {
  customer: { label: "", email: "", name: "", phone: "" },
  lines: [], customLines: [], discountType: "none", discountValue: "", discountReason: "", code: "",
  shipping: { mode: "none", rateId: "", name: "", price: "" },
  address: { name: "", phone: "", line1: "", line2: "", city: "", state: "", postalCode: "", country: "IN" },
  notes: "", tags: "",
};

type Country = { iso2: string; name: string };

/** UI state -> API payload (money typed in major units -> minor). Returns null while required numbers are invalid. */
function buildPayload(s: BuilderState, currency: string) {
  const lines = s.lines.map((l) => {
    const p = l.price.trim() === "" ? null : parseMajor(l.price, currency);
    return { variantId: l.variantId, quantity: l.quantity, ...(p !== null && p !== l.basePaise ? { overridePaise: p, overrideReason: l.reason } : {}) };
  });
  const customLines = s.customLines.flatMap((c) => {
    const p = parseMajor(c.price, currency);
    return c.title.trim() && p !== null ? [{ title: c.title.trim(), unitPaise: p, quantity: c.quantity }] : [];
  });
  let manualDiscount: { type: "percent" | "fixed"; value: number; reason?: string } | null = null;
  if (s.discountType !== "none" && s.discountValue.trim()) {
    const v = s.discountType === "percent" ? Math.round(Number(s.discountValue) * 100) : parseMajor(s.discountValue, currency);
    if (v !== null && Number.isFinite(v) && v >= 0) manualDiscount = { type: s.discountType, value: v, reason: s.discountReason };
  }
  const price = parseMajor(s.shipping.price || "0", currency);
  const shipping =
    s.shipping.mode === "rate" && s.shipping.rateId ? { mode: "rate" as const, rateId: s.shipping.rateId }
    : s.shipping.mode === "custom" && s.shipping.name.trim() && price !== null ? { mode: "custom" as const, name: s.shipping.name.trim(), pricePaise: price }
    : { mode: "none" as const };
  return {
    customer: s.customer.id ? { id: s.customer.id } : { email: s.customer.email.trim() || undefined, name: s.customer.name.trim() || undefined, phone: s.customer.phone.trim() || undefined },
    lines, customLines, manualDiscount, code: s.code.trim() || undefined, shipping,
    address: { ...s.address, line2: s.address.line2 || undefined },
    notes: s.notes.trim() || undefined,
    tags: s.tags.split(",").map((t) => t.trim()).filter(Boolean),
  };
}

export function DraftBuilder({ initial, draftId, currency, countries, canSearchCustomers }: {
  initial: BuilderState; draftId?: string; currency: string; countries: Country[]; canSearchCustomers: boolean;
}) {
  const router = useRouter();
  const [s, setS] = useState<BuilderState>(initial);
  const [quote, setQuote] = useState<DraftQuote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, startSave] = useTransition();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<VariantHit[]>([]);
  const [cq, setCq] = useState("");
  const [chits, setChits] = useState<CustomerHit[]>([]);
  const seq = useRef(0);
  const m = (n: number) => formatMoney(n, currency);
  const shownHits = q.trim().length >= 2 ? hits : [];
  const shownCustomers = cq.trim().length >= 2 ? chits : [];

  const payload = useMemo(() => buildPayload(s, currency), [s, currency]);
  const payloadJson = JSON.stringify(payload);

  useEffect(() => {
    if (payload.lines.length === 0 && payload.customLines.length === 0) return;
    const my = ++seq.current;
    const t = setTimeout(() => {
      quoteDraftAction(JSON.parse(payloadJson)).then((r) => {
        if (my !== seq.current) return;
        if (r.ok) { setQuote(r); setQuoteError(""); } else { setQuote(null); setQuoteError(r.error); }
      }).catch(() => my === seq.current && setQuoteError("Could not recalculate. Retry."));
    }, 350);
    return () => clearTimeout(t);
  }, [payloadJson, payload.lines.length, payload.customLines.length]);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => searchVariantsAction(q).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (!canSearchCustomers || cq.trim().length < 2) return;
    const t = setTimeout(() => searchCustomersAction(cq).then(setChits).catch(() => setChits([])), 250);
    return () => clearTimeout(t);
  }, [cq, canSearchCustomers]);

  const set = (patch: Partial<BuilderState>) => setS((p) => ({ ...p, ...patch }));
  const setLine = (i: number, patch: Partial<BuilderLine>) => set({ lines: s.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const addVariant = (h: VariantHit) => {
    const at = s.lines.findIndex((l) => l.variantId === h.variantId);
    if (at >= 0) setLine(at, { quantity: Math.min(9999, s.lines[at].quantity + 1) });
    else set({ lines: [...s.lines, { variantId: h.variantId, title: h.title, sku: h.sku, quantity: 1, basePaise: h.pricePaise, price: minorToMajorString(h.pricePaise, currency), reason: "" }] });
    setQ(""); setHits([]);
  };
  const needsReason = (l: BuilderLine) => l.price.trim() !== "" && parseMajor(l.price, currency) !== l.basePaise;

  const save = () => {
    setSaveError("");
    if (needsReasonAny()) { setSaveError("Give a reason for every custom price."); return; }
    startSave(async () => {
      const r = await saveDraftAction(JSON.parse(payloadJson), draftId ?? null);
      if (r.ok) router.push(`/admin/draft-orders/${r.id}?ok=${encodeURIComponent("Draft saved.")}`);
      else setSaveError(r.error);
    });
  };
  function needsReasonAny() { return s.lines.some((l) => needsReason(l) && !l.reason.trim()); }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0 space-y-6">
        <Card>
          <CardHeader title="Customer" description="Search an existing customer or enter an email to create one." />
          <CardBody className="space-y-3">
            {s.customer.id ? (
              <div className="flex items-center justify-between rounded-lg bg-surface-muted p-3 text-sm">
                <span>{s.customer.label}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => set({ customer: { label: "", email: "", name: "", phone: "" } })}>Change</Button>
              </div>
            ) : (
              <>
                {canSearchCustomers && (
                  <div className="relative">
                    <Input value={cq} onChange={(e) => setCq(e.target.value)} placeholder="Search customers by name, email or phone" aria-label="Search customers" />
                    {shownCustomers.length > 0 && (
                      <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
                        {shownCustomers.map((c) => (
                          <li key={c.id}>
                            <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted" onClick={() => {
                              set({ customer: { id: c.id, label: `${c.name ?? c.email} (${c.email})`, email: c.email, name: c.name ?? "", phone: c.phone ?? "" }, address: { ...s.address, name: s.address.name || c.name || "", phone: s.address.phone || c.phone || "" } });
                              setCq(""); setChits([]);
                            }}>{c.name ?? c.email} <span className="text-muted">{c.email}</span></button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input value={s.customer.email} onChange={(e) => set({ customer: { ...s.customer, email: e.target.value } })} type="email" placeholder="Email (new customer)" aria-label="Email" />
                  <Input value={s.customer.name} onChange={(e) => set({ customer: { ...s.customer, name: e.target.value } })} placeholder="Name" aria-label="Name" />
                  <Input value={s.customer.phone} onChange={(e) => set({ customer: { ...s.customer, phone: e.target.value } })} placeholder="Phone" aria-label="Phone" />
                </div>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Products" />
          <CardBody className="space-y-4">
            <div className="relative">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products by name, SKU, barcode or PID" aria-label="Search products" />
              {shownHits.length > 0 && (
                <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-border bg-surface shadow-lg">
                  {shownHits.map((h) => (
                    <li key={h.variantId}>
                      <button type="button" onClick={() => addVariant(h)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-surface-muted">
                        <span className="min-w-0 truncate">{h.title} <span className="text-muted">{h.sku}</span></span>
                        <span className="shrink-0 tabular-nums text-muted">{m(h.pricePaise)} {h.tracked ? `· ${h.stock} in stock` : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {s.lines.length === 0 && s.customLines.length === 0 && <p className="text-sm text-muted">Search above to add products, or add a custom item.</p>}

            {s.lines.map((l, i) => (
              <div key={l.variantId} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 text-sm"><p className="font-medium text-text">{l.title}</p><p className="text-xs text-muted">{l.sku}</p></div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => set({ lines: s.lines.filter((_, j) => j !== i) })}>Remove</Button>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[6rem_9rem_1fr]">
                  <Input type="number" min={1} max={9999} value={l.quantity} aria-label="Quantity" onChange={(e) => setLine(i, { quantity: Math.max(1, Math.min(9999, Math.floor(Number(e.target.value)) || 1)) })} />
                  <Input inputMode="decimal" value={l.price} aria-label={`Unit price (${currency})`} onChange={(e) => setLine(i, { price: e.target.value })} aria-invalid={l.price.trim() !== "" && parseMajor(l.price, currency) === null} />
                  {needsReason(l) ? <Input value={l.reason} maxLength={200} placeholder="Reason for custom price (required)" aria-label="Reason for custom price" onChange={(e) => setLine(i, { reason: e.target.value })} /> : <span className="self-center text-xs text-muted">{l.basePaise !== null && `List price ${m(l.basePaise)}`}</span>}
                </div>
              </div>
            ))}

            {s.customLines.map((c, i) => (
              <div key={i} className="grid grid-cols-1 gap-2 rounded-lg border border-dashed border-border-strong p-3 sm:grid-cols-[1fr_6rem_9rem_auto]">
                <Input value={c.title} placeholder="Custom item name" aria-label="Custom item name" maxLength={160} onChange={(e) => set({ customLines: s.customLines.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                <Input type="number" min={1} value={c.quantity} aria-label="Quantity" onChange={(e) => set({ customLines: s.customLines.map((x, j) => (j === i ? { ...x, quantity: Math.max(1, Math.floor(Number(e.target.value)) || 1) } : x)) })} />
                <Input inputMode="decimal" value={c.price} placeholder={`Price (${currency})`} aria-label="Custom item price" onChange={(e) => set({ customLines: s.customLines.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)) })} />
                <Button type="button" variant="ghost" size="sm" onClick={() => set({ customLines: s.customLines.filter((_, j) => j !== i) })}>Remove</Button>
              </div>
            ))}
            <Button type="button" variant="secondary" size="sm" disabled={s.customLines.length >= 20} onClick={() => set({ customLines: [...s.customLines, { title: "", price: "", quantity: 1 }] })}>Add custom item</Button>
            <p className="text-xs text-muted">Custom items are not linked to inventory and do not reduce stock.</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Discount" />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Manual discount" htmlFor="dtype">
                <Select id="dtype" value={s.discountType} onChange={(e) => set({ discountType: e.target.value as BuilderState["discountType"] })}>
                  <option value="none">None</option><option value="percent">Percentage</option><option value="fixed">Fixed amount</option>
                </Select>
              </Field>
              {s.discountType !== "none" && (
                <>
                  <Field label={s.discountType === "percent" ? "Percent" : `Amount (${currency})`} htmlFor="dval"><Input id="dval" inputMode="decimal" value={s.discountValue} onChange={(e) => set({ discountValue: e.target.value })} /></Field>
                  <Field label="Reason" htmlFor="dreason"><Input id="dreason" maxLength={200} value={s.discountReason} onChange={(e) => set({ discountReason: e.target.value })} /></Field>
                </>
              )}
            </div>
            <Field label="Discount code" htmlFor="code" hint="Validated by the discount engine (limits, eligibility and combinations apply)."><Input id="code" value={s.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} maxLength={40} /></Field>
            {quote?.rejected.map((r) => <Alert key={r.code} tone="warning">{r.code}: {r.reason}</Alert>)}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Delivery" description="Address drives shipping rates and tax." />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input value={s.address.name} onChange={(e) => set({ address: { ...s.address, name: e.target.value } })} placeholder="Recipient name" aria-label="Recipient name" />
              <Input value={s.address.phone} onChange={(e) => set({ address: { ...s.address, phone: e.target.value } })} placeholder="Phone" aria-label="Recipient phone" />
              <Input className="sm:col-span-2" value={s.address.line1} onChange={(e) => set({ address: { ...s.address, line1: e.target.value } })} placeholder="Address line 1" aria-label="Address line 1" />
              <Input className="sm:col-span-2" value={s.address.line2} onChange={(e) => set({ address: { ...s.address, line2: e.target.value } })} placeholder="Address line 2" aria-label="Address line 2" />
              <Input value={s.address.city} onChange={(e) => set({ address: { ...s.address, city: e.target.value } })} placeholder="City" aria-label="City" />
              <Input value={s.address.state} onChange={(e) => set({ address: { ...s.address, state: e.target.value } })} placeholder="State / region" aria-label="State" />
              <Input value={s.address.postalCode} onChange={(e) => set({ address: { ...s.address, postalCode: e.target.value } })} placeholder="Postal code" aria-label="Postal code" />
              <Select value={s.address.country} onChange={(e) => set({ address: { ...s.address, country: e.target.value } })} aria-label="Country">
                {countries.map((c) => <option key={c.iso2} value={c.iso2}>{c.name}</option>)}
              </Select>
            </div>
            <Field label="Shipping" htmlFor="ship">
              <Select id="ship" value={s.shipping.mode === "rate" ? `rate:${s.shipping.rateId}` : s.shipping.mode} onChange={(e) => {
                const v = e.target.value;
                if (v.startsWith("rate:")) set({ shipping: { ...s.shipping, mode: "rate", rateId: v.slice(5) } });
                else set({ shipping: { ...s.shipping, mode: v as "none" | "custom", rateId: "" } });
              }}>
                <option value="none">No shipping charge</option>
                {quote?.shippingOptions.map((o) => <option key={o.rateId} value={`rate:${o.rateId}`}>{o.name} - {o.free ? "Free" : m(o.pricePaise)}{o.etaText ? ` (${o.etaText})` : ""}</option>)}
                <option value="custom">Custom amount</option>
              </Select>
            </Field>
            {s.shipping.mode === "custom" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input value={s.shipping.name} maxLength={80} onChange={(e) => set({ shipping: { ...s.shipping, name: e.target.value } })} placeholder="Shipping name, e.g. Hand delivery" aria-label="Custom shipping name" />
                <Input inputMode="decimal" value={s.shipping.price} onChange={(e) => set({ shipping: { ...s.shipping, price: e.target.value } })} placeholder={`Amount (${currency})`} aria-label="Custom shipping amount" />
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Notes and tags" />
          <CardBody className="space-y-3">
            <Textarea value={s.notes} rows={3} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} placeholder="Internal notes (e.g. WhatsApp conversation reference)" aria-label="Notes" />
            <Input value={s.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="Tags, comma separated (phone, whatsapp)" aria-label="Tags" />
          </CardBody>
        </Card>
      </div>

      <aside className="min-w-0">
        <div className="sticky top-4 space-y-4">
          <Card>
            <CardHeader title="Summary" description="Recalculated on the server from current prices." />
            <CardBody className="space-y-2 text-sm">
              {quoteError && <Alert tone="danger">{quoteError}</Alert>}
              {!quote && !quoteError && <p className="text-muted">Add items to see totals.</p>}
              {quote && (
                <dl className="space-y-1.5">
                  <Row l="Subtotal" v={m(quote.totals.subtotalPaise)} />
                  {quote.totals.discountPaise > 0 && <Row l="Discount" v={`-${m(quote.totals.discountPaise)}`} />}
                  {quote.applied.map((a) => <p key={a.discountId} className="text-xs text-muted"><Badge tone="success">{a.code ?? "auto"}</Badge> {a.title}</p>)}
                  <Row l={quote.shippingName ? `Shipping (${quote.shippingName})` : "Shipping"} v={m(quote.totals.shippingPaise)} />
                  {quote.totals.shippingDiscountPaise > 0 && <Row l="Shipping discount" v={`-${m(quote.totals.shippingDiscountPaise)}`} />}
                  <Row l={quote.pricesIncludeTax ? "Tax (included)" : "Tax"} v={m(quote.totals.taxPaise)} />
                  <div className="flex justify-between border-t border-border pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{m(quote.totals.totalPaise)}</dd></div>
                  {quote.taxBreakdown.map((t) => <p key={t.name} className="text-xs text-muted">{t.name} {t.ratePct}%: {m(t.amountPaise)}</p>)}
                </dl>
              )}
              {quote?.warnings.map((w) => <Alert key={w} tone="warning">{w}</Alert>)}
            </CardBody>
          </Card>
          {saveError && <Alert tone="danger">{saveError}</Alert>}
          <Button type="button" variant="primary" className="w-full" loading={saving} onClick={save} disabled={saving || (s.lines.length === 0 && s.customLines.length === 0)}>
            {draftId ? "Save draft" : "Create draft"}
          </Button>
          <p className="text-xs text-muted">Stock is not reserved until you complete the draft.</p>
        </div>
      </aside>
    </div>
  );
}

function Row({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-muted">{l}</dt><dd className="tabular-nums text-text">{v}</dd></div>;
}
