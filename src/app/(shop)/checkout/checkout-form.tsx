"use client";

import { useActionState, useCallback, useEffect, useId, useRef, useState } from "react";
import { applyDiscountCode, removeDiscountCode } from "@/lib/cart/actions";
import { captureCheckoutEmail, lookupPincodeInfo, placeOrder, quoteCheckout, type CheckoutQuote } from "@/lib/checkout/actions";
import { COUNTRY_OPTIONS, INDIAN_STATE_OPTIONS, matchIndianState } from "@/lib/checkout/geo";
import { formatMoney } from "@/lib/checkout/money";
import { normalizePhone, validPostal } from "@/lib/checkout/schema";
import type { Quote } from "@/lib/checkout/quote";
import type { CheckoutState } from "@/lib/checkout/types";
import { Totals } from "@/components/shop/cart/CartSummary";
import { ProductImage } from "@/components/shop/ProductImage";
import { SdkPay } from "./sdk-pay";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type SavedAddress = { id: string; line1: string; line2: string | null; city: string; state: string; postalCode: string; country: string; phone: string | null };
export type Prefill = { email: string; name: string; phone: string };

type Props = { initial: CheckoutQuote | { error: string }; prefill: Prefill; addresses: SavedAddress[] };

const input = "w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-base text-text shadow-card sm:text-sm aria-[invalid=true]:border-danger";

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: (p: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode }) {
  const id = useId();
  const dId = `${id}-d`;
  return (
    <div className="text-sm">
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": error || hint ? dId : undefined })}
      {(error || hint) && (
        <p id={dId} className={`mt-1 ${error ? "text-danger" : "text-muted"}`} role={error ? "alert" : undefined}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

function Section({ title, children, step }: { title: string; children: React.ReactNode; step: number }) {
  return (
    <section className="space-y-5 rounded-2xl border border-border bg-surface p-5 text-text shadow-card sm:p-6" aria-labelledby={`sec-${step}`}>
      <h2 id={`sec-${step}`} className="flex items-center gap-3 text-lg font-semibold">
        <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent-soft-foreground">{step}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function CheckoutForm({ initial, prefill, addresses }: Props) {
  const first = "quote" in initial ? initial : null;
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrder, {});
  const utmRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState(prefill.email);
  const [marketing, setMarketing] = useState(false);
  const [name, setName] = useState(prefill.name);
  const [phone, setPhone] = useState(prefill.phone);
  const [country, setCountry] = useState(first?.quote.country ?? "IN");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [pin, setPin] = useState("");
  const [rateId, setRateId] = useState(first?.quote.shipping.selectedRateId ?? "");
  const [pm, setPm] = useState(first?.paymentMethod ?? "");
  const [giftInput, setGiftInput] = useState("");
  const [giftCode, setGiftCode] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [note, setNote] = useState(first?.quote.note ?? "");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [data, setData] = useState<CheckoutQuote | null>(first);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(("error" in initial && initial.error) || null);
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const [pinInfo, setPinInfo] = useState<{ pin: string; text: string } | null>(null);
  const seq = useRef(0);

  const isIN = country === "IN";
  const touch = (k: string) => setTouched((t) => (t[k] ? t : { ...t, [k]: true }));

  // UTM capture (unchanged behaviour).
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const found: Record<string, string> = {};
      for (const k of UTM_KEYS) {
        const v = sp.get(k) ?? sessionStorage.getItem(k);
        if (v) {
          found[k] = v;
          sessionStorage.setItem(k, v);
        }
      }
      if (utmRef.current && Object.keys(found).length) utmRef.current.value = JSON.stringify(found);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const requote = useCallback(
    async (over: Partial<{ rate: string; method: string; gift: string }> = {}) => {
      const id = ++seq.current;
      setQuoting(true);
      const r = await quoteCheckout({
        country,
        state: region || undefined,
        postalCode: pin || undefined,
        shippingRateId: over.rate ?? (rateId || undefined),
        paymentMethod: over.method ?? (pm || undefined),
        giftCode: (over.gift ?? giftCode) || undefined,
        email: EMAIL_RE.test(email) ? email : undefined,
      }).catch(() => ({ error: "Could not update your totals. Check your connection." }));
      if (id !== seq.current) return;
      setQuoting(false);
      if ("error" in r && !("quote" in r)) {
        setQuoteError(r.error);
        return;
      }
      const d = r as CheckoutQuote;
      setQuoteError(null);
      setData(d);
      // Keep selections valid for the new destination/currency (server is still the authority on placeOrder).
      const sel = d.quote.shipping.options.some((o) => o.rateId === (over.rate ?? rateId)) ? (over.rate ?? rateId) : (d.quote.shipping.selectedRateId ?? "");
      setRateId(sel);
      setPm((cur) => (d.methods.some((m) => m.id === (over.method ?? cur)) ? (over.method ?? cur) : (d.paymentMethod ?? "")));
    },
    [country, region, pin, rateId, pm, giftCode, email],
  );

  // Re-price when the destination (country / state / pincode) or gift card changes: the market follows the country.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    const t = setTimeout(() => void requote(), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, region, pin, giftCode]);

  // Abandoned-checkout capture: debounced, only for a plausible email.
  useEffect(() => {
    if (!EMAIL_RE.test(email)) return;
    const t = setTimeout(() => void captureCheckoutEmail(email, marketing, country).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [email, marketing, country]);

  // India pincode auto-fill (city/state), only while those fields are untouched or empty.
  useEffect(() => {
    if (!isIN || !/^[1-9]\d{5}$/.test(pin)) return;
    let live = true;
    lookupPincodeInfo(pin)
      .then((r) => {
        if (!live) return;
        if (!r) return;
        const st = matchIndianState(r.state);
        if (st) setRegion(st);
        if (r.city && !city) setCity(r.city);
        setPinInfo({ pin, text: `${r.city ? r.city + ", " : ""}${r.state}` });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, isIN]);

  const fillSaved = (id: string) => {
    const a = addresses.find((x) => x.id === id);
    if (!a) return;
    setCountry(a.country || "IN");
    setLine1(a.line1);
    setLine2(a.line2 ?? "");
    setCity(a.city);
    setRegion(a.state);
    setPin(a.postalCode);
    if (a.phone) setPhone(a.phone);
  };

  const q: Quote | null = data?.quote ?? null;
  const methods = data?.methods ?? [];

  // Inline validation (mirrors the server schema; the server remains authoritative).
  const errs: Record<string, string | undefined> = {
    email: EMAIL_RE.test(email) ? undefined : "Enter a valid email",
    name: name.trim().length >= 2 ? undefined : "Enter your full name",
    phone: normalizePhone(phone, country) ? undefined : isIN ? "Enter a valid 10-digit mobile number" : "Enter a valid phone number (7-15 digits)",
    line1: line1.trim().length >= 3 ? undefined : "Enter your address",
    city: city.trim().length >= 2 ? undefined : "Enter your city",
    state: region.trim().length >= 2 ? undefined : "Enter your state / region",
    postalCode: validPostal(pin, country) ? undefined : isIN ? "Enter a valid 6-digit pincode" : "Enter a valid postal code",
  };
  const shown = (k: string) => state.fieldErrors?.[k] ?? (touched[k] ? errs[k] : undefined);
  const invalid = Object.values(errs).some(Boolean);

  if (state.sdk) return <SdkPay payment={state.sdk} />;

  if (!q) return <p role="alert" className="text-danger">{quoteError ?? "Could not load checkout."}</p>;
  const free = q.totals.totalPaise === 0;
  const canPay = !pending && !quoting && !invalid && (free || !!pm) && (!q.shipping.required || !!rateId);
  const payLabel = pending ? "Placing order..." : free ? "Place order" : pm === "cod" ? `Place order - ${formatMoney(q.totals.totalPaise, q.currency)}` : `Pay ${formatMoney(q.totals.totalPaise, q.currency)}`;

  const applyCode = async () => {
    if (!codeInput.trim()) return;
    const r = await applyDiscountCode(codeInput);
    setCodeMsg(r.ok ? null : (r.message ?? "That code can't be applied."));
    if (r.ok) setCodeInput("");
    await requote();
  };

  const summary = (
    <div className="space-y-4">
      <ul className="space-y-3" aria-label="Order items">
        {q.lines.filter((l) => l.qty > 0).map((l) => (
          <li key={l.variantId} className="flex items-center gap-3 text-sm">
            <div className="relative shrink-0">
              <ProductImage sizes="96px" image={l.image ? { url: l.image, alt: l.title } : null} className="size-14 rounded-lg border border-border" />
              <span className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full bg-accent text-[11px] text-accent-foreground">{l.qty}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{l.title}</p>
              {l.variantTitle && <p className="truncate text-muted">{l.variantTitle}</p>}
            </div>
            <span className="tabular-nums">{formatMoney(l.linePaise - l.lineDiscountPaise, q.currency)}</span>
          </li>
        ))}
      </ul>
      <div>
        <div className="flex gap-2">
          <input
            aria-label="Discount code"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void applyCode())}
            placeholder="Discount code"
            maxLength={40}
            autoComplete="off"
            className={`${input} min-w-0 flex-1 uppercase placeholder:normal-case`}
          />
          <button type="button" onClick={applyCode} disabled={!codeInput.trim() || quoting} className="rounded-lg border border-border-strong bg-surface text-text transition-colors hover:bg-surface-muted px-4 text-sm font-medium disabled:opacity-50">
            Apply
          </button>
        </div>
        {codeMsg && <p role="alert" className="mt-1 text-sm text-danger">{codeMsg}</p>}
        {q.rejected.map((r) => (
          <p key={r.code} role="alert" className="mt-1 text-sm text-danger">{r.code}: {r.reason}</p>
        ))}
        {q.codes.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Applied discount codes">
            {q.codes.map((k) => (
              <li key={k} className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
                {k}
                <button type="button" aria-label={`Remove code ${k}`} onClick={async () => { await removeDiscountCode(k); await requote(); }} className="ml-1 hover:text-danger">
                  &times;
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <div className="flex gap-2">
          <input
            aria-label="Gift card code"
            value={giftInput}
            onChange={(e) => setGiftInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), giftInput.trim() && setGiftCode(giftInput.trim()))}
            placeholder="Gift card code"
            maxLength={40}
            autoComplete="off"
            className={`${input} min-w-0 flex-1 uppercase placeholder:normal-case`}
          />
          <button type="button" onClick={() => { setGiftCode(giftInput.trim()); }} disabled={!giftInput.trim() || quoting} className="rounded-lg border border-border-strong bg-surface text-text transition-colors hover:bg-surface-muted px-4 text-sm font-medium disabled:opacity-50">
            Apply
          </button>
        </div>
        {q.giftCardError && <p role="alert" className="mt-1 text-sm text-danger">{q.giftCardError}</p>}
        {q.giftCard && (
          <p className="mt-1 text-sm text-success">
            Gift card {q.giftCard.code.slice(0, 4)}... applied: {formatMoney(q.giftCard.appliedPaise, q.currency)}{" "}
            <button type="button" className="underline" onClick={() => { setGiftCode(""); setGiftInput(""); }}>Remove</button>
          </p>
        )}
      </div>
      <Totals quote={q} final />
      {q.currency !== "INR" && <p className="text-xs text-muted">Prices for {q.marketName || q.country} are shown and charged in {q.currency}.</p>}
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[1fr_380px]">
      <form id="checkout-form" action={action} className="space-y-5" noValidate>
        <input type="hidden" name="utm" ref={utmRef} defaultValue="" />
        <input type="hidden" name="giftCode" value={giftCode} />

        <details className="rounded-xl border border-border bg-surface p-4 text-text shadow-card md:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
            <span>Order summary ({q.itemCount})</span>
            <span className="tabular-nums">{formatMoney(q.totals.totalPaise, q.currency)}</span>
          </summary>
          <div className="mt-4">{summary}</div>
        </details>

        <Section step={1} title="Contact">
          <Field label="Email" error={shown("email")}>
            {(p) => (
              <input {...p} name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => touch("email")} className={input} />
            )}
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="marketingConsent" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-0.5 size-4" />
            <span>Email me with news and offers (you can unsubscribe any time)</span>
          </label>
        </Section>

        <Section step={2} title="Shipping address">
          {addresses.length > 0 && (
            <Field label="Saved addresses">
              {(p) => (
                <select {...p} defaultValue="" onChange={(e) => fillSaved(e.target.value)} className={input}>
                  <option value="">Use a saved address...</option>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.line1}, {a.city} {a.postalCode}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <Field label="Country / region" error={state.fieldErrors?.country}>
            {(p) => (
              <select {...p} name="country" autoComplete="country" value={country} onChange={(e) => { setCountry(e.target.value); setRegion(""); }} className={input}>
                {COUNTRY_OPTIONS.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Full name" error={shown("name")}>
            {(p) => <input {...p} name="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} onBlur={() => touch("name")} className={input} />}
          </Field>
          <Field label={isIN ? "Mobile number" : "Phone"} error={shown("phone")}>
            {(p) => (
              <input {...p} name="phone" type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => touch("phone")} className={input} />
            )}
          </Field>
          <Field label="Address" error={shown("line1")}>
            {(p) => <input {...p} name="line1" autoComplete="address-line1" required value={line1} onChange={(e) => setLine1(e.target.value)} onBlur={() => touch("line1")} className={input} />}
          </Field>
          <Field label="Apartment, suite, etc. (optional)">
            {(p) => <input {...p} name="line2" autoComplete="address-line2" value={line2} onChange={(e) => setLine2(e.target.value)} className={input} />}
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={isIN ? "Pincode" : "Postal code"} error={shown("postalCode")} hint={isIN && pinInfo?.pin === pin ? pinInfo.text : undefined}>
              {(p) => (
                <input
                  {...p}
                  name="postalCode"
                  inputMode={isIN ? "numeric" : "text"}
                  maxLength={isIN ? 6 : 12}
                  autoComplete="postal-code"
                  required
                  value={pin}
                  onChange={(e) => setPin(isIN ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value)}
                  onBlur={() => touch("postalCode")}
                  className={input}
                />
              )}
            </Field>
            <Field label="City" error={shown("city")}>
              {(p) => <input {...p} name="city" autoComplete="address-level2" required value={city} onChange={(e) => setCity(e.target.value)} onBlur={() => touch("city")} className={input} />}
            </Field>
          </div>
          <Field label={isIN ? "State" : "State / region"} error={shown("state")}>
            {(p) =>
              isIN ? (
                <select {...p} name="state" autoComplete="address-level1" required value={region} onChange={(e) => setRegion(e.target.value)} onBlur={() => touch("state")} className={input}>
                  <option value="">Select state</option>
                  {INDIAN_STATE_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <input {...p} name="state" autoComplete="address-level1" required value={region} onChange={(e) => setRegion(e.target.value)} onBlur={() => touch("state")} className={input} />
              )
            }
          </Field>
        </Section>

        <Section step={3} title="Delivery method">
          {!q.shipping.required ? (
            <p className="text-sm text-muted">Nothing in your order needs shipping.</p>
          ) : q.shipping.options.length === 0 ? (
            <p role="alert" className="text-sm text-danger">We don&apos;t deliver to this address yet. Try a different country or pincode.</p>
          ) : (
            <fieldset className="space-y-2" aria-busy={quoting}>
              <legend className="sr-only">Delivery method</legend>
              {q.shipping.options.map((o) => (
                <label key={o.rateId} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-sm transition-colors ${rateId === o.rateId ? "border-accent bg-accent-soft/50 ring-1 ring-accent" : "border-border-strong"}`}>
                  <input type="radio" name="shippingRateId" value={o.rateId} checked={rateId === o.rateId} onChange={() => { setRateId(o.rateId); void requote({ rate: o.rateId }); }} />
                  <span className="flex-1">
                    <span className="block font-medium">{o.name}</span>
                    {o.etaText && <span className="block text-muted">{o.etaText}</span>}
                  </span>
                  <span className="tabular-nums">{o.pricePaise === 0 ? "Free" : formatMoney(o.pricePaise, q.currency)}</span>
                </label>
              ))}
            </fieldset>
          )}
          {state.fieldErrors?.shippingRateId && <p role="alert" className="text-sm text-danger">{state.fieldErrors.shippingRateId}</p>}
        </Section>

        <Section step={4} title="Payment">
          {free ? (
            <p className="text-sm text-muted">Nothing to pay: your order is fully covered.</p>
          ) : methods.length === 0 ? (
            <p role="alert" className="text-sm text-danger">No payment methods are available for this destination.</p>
          ) : (
            <fieldset className="space-y-2" aria-busy={quoting}>
              <legend className="sr-only">Payment method</legend>
              {methods.map((m) => (
                <label key={m.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-sm transition-colors ${pm === m.id ? "border-accent bg-accent-soft/50 ring-1 ring-accent" : "border-border-strong"}`}>
                  <input type="radio" name="paymentMethod" value={m.id} checked={pm === m.id} onChange={() => { setPm(m.id); void requote({ method: m.id }); }} />
                  <span className="flex-1 font-medium">{m.label}</span>
                  {m.id === "cod" && q.shipping.options.find((o) => o.rateId === rateId)?.codFeePaise ? (
                    <span className="text-muted">+{formatMoney(q.shipping.options.find((o) => o.rateId === rateId)!.codFeePaise, q.currency)} fee</span>
                  ) : null}
                </label>
              ))}
            </fieldset>
          )}
          {data?.hiddenReasons.map((r) => (
            <p key={r} className="text-xs text-muted">{r}</p>
          ))}
          {state.fieldErrors?.paymentMethod && <p role="alert" className="text-sm text-danger">{state.fieldErrors.paymentMethod}</p>}
        </Section>

        <label className="block text-sm">
          <span className="mb-1 block font-medium">Order note (optional)</span>
          <textarea name="note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={input} placeholder="Delivery instructions, gift message..." />
        </label>

        {(state.error || quoteError) && (
          <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{state.error ?? quoteError}</p>
        )}

        <button disabled={!canPay} className="hidden w-full rounded-lg bg-accent px-5 py-3.5 transition-colors hover:bg-accent-hover text-base font-medium text-accent-foreground disabled:opacity-50 md:block">
          {payLabel}
        </button>

        <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted">
          <li>Secure checkout</li>
          <li>Prices recalculated on our servers</li>
          <li>Easy returns</li>
        </ul>

        {/* Mobile: sticky pay bar */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface p-3 md:hidden">
          <button disabled={!canPay} form="checkout-form" className="w-full rounded-lg bg-accent px-5 py-3.5 text-base font-medium text-accent-foreground disabled:opacity-50">
            {quoting ? "Updating totals..." : payLabel}
          </button>
        </div>
      </form>

      <aside className="hidden h-fit rounded-2xl border border-border bg-surface p-6 text-text shadow-card md:sticky md:top-24 md:block" aria-label="Order summary">
        <h2 className="mb-4 text-lg font-semibold">Order summary</h2>
        {summary}
      </aside>
    </div>
  );
}
