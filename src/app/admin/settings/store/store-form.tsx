/* eslint-disable @next/next/no-img-element -- logo hosts are admin-configured */
"use client";

import { useRef, useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Select, Switch } from "@/components/ui";
import { TIMEZONES, type CheckoutConfig, type StoreProfile } from "@/lib/store-profile/schema";
import { saveCheckoutConfig, saveStoreProfile, type SaveResult } from "./actions";

type Msg = { tone: "success" | "danger"; text: string } | null;
const report = (r: SaveResult, ok: string): Msg => (r.ok ? { tone: "success", text: ok } : { tone: "danger", text: r.errors.join(" | ") });
const SOCIAL = ["instagram", "facebook", "x", "youtube", "tiktok", "linkedin", "pinterest"] as const;
const POLICIES = [
  ["refund", "Refund policy"],
  ["privacy", "Privacy policy"],
  ["terms", "Terms of service"],
  ["shipping", "Shipping policy"],
] as const;

function ImageField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint: string }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function upload(f: File) {
    setBusy(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("folder", "/brand");
      const r = await fetch("/api/media", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { created?: { url: string }[]; errors?: { error: string }[]; error?: string };
      if (j.created?.[0]) onChange(j.created[0].url);
      else setErr(j.errors?.[0]?.error ?? j.error ?? "Upload failed");
    } catch {
      setErr("Upload failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Field label={label} hint={hint} error={err || undefined}>
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-muted">
          {value ? <img src={value} alt="" className="h-full w-full object-contain" /> : <span className="text-[10px] text-muted">none</span>}
        </div>
        <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://... or /uploads/..." aria-label={`${label} URL`} />
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button size="sm" variant="secondary" loading={busy} onClick={() => file.current?.click()}>Upload</Button>
        {value && <Button size="sm" variant="ghost" onClick={() => onChange("")}>Remove</Button>}
      </div>
    </Field>
  );
}

export function StoreForm({ profile, checkout }: { profile: StoreProfile; checkout: CheckoutConfig }) {
  const [p, setP] = useState(profile);
  const [c, setC] = useState(checkout);
  const [cod, setCod] = useState(checkout.codMaxPaise === null ? "" : String(checkout.codMaxPaise / 100));
  const [pm, setPm] = useState<Msg>(null);
  const [cm, setCm] = useState<Msg>(null);
  const [busy, setBusy] = useState<"p" | "c" | null>(null);

  const set = <K extends keyof StoreProfile>(k: K, v: StoreProfile[K]) => setP((s) => ({ ...s, [k]: v }));
  const setAddr = (k: keyof StoreProfile["address"], v: string) => setP((s) => ({ ...s, address: { ...s.address, [k]: v } }));

  async function saveP() {
    setBusy("p");
    setPm(null);
    setPm(report(await saveStoreProfile(p), "Store profile saved."));
    setBusy(null);
  }
  async function saveC() {
    setBusy("c");
    setCm(null);
    const minor = cod.trim() === "" ? null : Math.round(Number(cod) * 100);
    if (minor !== null && (!Number.isFinite(minor) || minor < 0)) {
      setCm({ tone: "danger", text: "COD maximum must be a positive number." });
      setBusy(null);
      return;
    }
    setCm(report(await saveCheckoutConfig({ ...c, codMaxPaise: minor }), "Checkout settings saved."));
    setBusy(null);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Store profile" description="Shown on invoices, emails and the storefront footer." actions={<Button loading={busy === "p"} onClick={saveP}>Save profile</Button>} />
        <CardBody className="space-y-6">
          {pm && <Alert tone={pm.tone}>{pm.text}</Alert>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Store name" htmlFor="s-name" required><Input id="s-name" value={p.name} onChange={(e) => set("name", e.target.value)} maxLength={120} /></Field>
            <Field label="Legal business name" htmlFor="s-legal"><Input id="s-legal" value={p.legalName ?? ""} onChange={(e) => set("legalName", e.target.value)} /></Field>
            <Field label="Contact email" htmlFor="s-email"><Input id="s-email" type="email" value={p.email ?? ""} onChange={(e) => set("email", e.target.value)} /></Field>
            <Field label="Phone" htmlFor="s-phone"><Input id="s-phone" value={p.phone ?? ""} onChange={(e) => set("phone", e.target.value)} placeholder="+91 98765 43210" /></Field>
            <Field label="GSTIN / Tax ID" htmlFor="s-tax" hint="Printed on invoices."><Input id="s-tax" value={p.taxId ?? ""} onChange={(e) => set("taxId", e.target.value)} /></Field>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-text">Business address</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Address line 1" htmlFor="a1"><Input id="a1" value={p.address.line1 ?? ""} onChange={(e) => setAddr("line1", e.target.value)} /></Field>
              <Field label="Address line 2" htmlFor="a2"><Input id="a2" value={p.address.line2 ?? ""} onChange={(e) => setAddr("line2", e.target.value)} /></Field>
              <Field label="City" htmlFor="a3"><Input id="a3" value={p.address.city ?? ""} onChange={(e) => setAddr("city", e.target.value)} /></Field>
              <Field label="State / region" htmlFor="a4"><Input id="a4" value={p.address.state ?? ""} onChange={(e) => setAddr("state", e.target.value)} /></Field>
              <Field label="Postal code" htmlFor="a5"><Input id="a5" value={p.address.postalCode ?? ""} onChange={(e) => setAddr("postalCode", e.target.value)} /></Field>
              <Field label="Country (ISO code)" htmlFor="a6"><Input id="a6" value={p.address.country ?? ""} onChange={(e) => setAddr("country", e.target.value)} maxLength={2} placeholder="IN" /></Field>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ImageField label="Logo" value={p.logoUrl ?? ""} onChange={(v) => set("logoUrl", v)} hint="Transparent PNG, at least 256px wide." />
            <ImageField label="Favicon" value={p.faviconUrl ?? ""} onChange={(v) => set("faviconUrl", v)} hint="Square, 64x64 or larger." />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Timezone" htmlFor="s-tz">
              <Select id="s-tz" value={p.timezone} onChange={(e) => set("timezone", e.target.value)}>
                {[...new Set([p.timezone, ...TIMEZONES])].map((t) => <option key={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Weight unit" htmlFor="s-wu">
              <Select id="s-wu" value={p.weightUnit} onChange={(e) => set("weightUnit", e.target.value as StoreProfile["weightUnit"])}>
                <option value="g">Grams (g)</option>
                <option value="kg">Kilograms (kg)</option>
                <option value="lb">Pounds (lb)</option>
                <option value="oz">Ounces (oz)</option>
              </Select>
            </Field>
            <Field label="Order ID prefix" htmlFor="s-op" hint={`Orders look like ${p.orderPrefix}1001`}><Input id="s-op" value={p.orderPrefix} onChange={(e) => set("orderPrefix", e.target.value)} maxLength={8} /></Field>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-text">Social links</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {SOCIAL.map((k) => (
                <Field key={k} label={k[0].toUpperCase() + k.slice(1)} htmlFor={`soc-${k}`}>
                  <Input id={`soc-${k}`} value={p.social[k] ?? ""} onChange={(e) => setP((s) => ({ ...s, social: { ...s.social, [k]: e.target.value } }))} placeholder="https://" />
                </Field>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-text">Policy pages</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {POLICIES.map(([k, label]) => (
                <Field key={k} label={label} htmlFor={`pol-${k}`} hint="A /path on this site or an https:// URL.">
                  <Input id={`pol-${k}`} value={p.policies[k] ?? ""} onChange={(e) => setP((s) => ({ ...s, policies: { ...s.policies, [k]: e.target.value } }))} placeholder={`/pages/${k}`} />
                </Field>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Checkout" description="Stored under checkout-config; read with getCheckoutConfig()." actions={<Button loading={busy === "c"} onClick={saveC}>Save checkout</Button>} />
        <CardBody className="space-y-5">
          {cm && <Alert tone={cm.tone}>{cm.text}</Alert>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Switch label="Allow guest checkout" checked={c.guestCheckout} onChange={(e) => setC({ ...c, guestCheckout: e.target.checked })} />
            <Switch label="Require phone number" checked={c.requirePhone} onChange={(e) => setC({ ...c, requirePhone: e.target.checked })} />
            <Switch label="Let customers add an order note" checked={c.orderNote} onChange={(e) => setC({ ...c, orderNote: e.target.checked })} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Low-stock threshold" htmlFor="c-low" hint="Flag variants at or below this stock.">
              <Input id="c-low" type="number" min={0} value={c.lowStockThreshold} onChange={(e) => setC({ ...c, lowStockThreshold: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
            </Field>
            <Field label="Return window (days)" htmlFor="c-ret" hint="0 disables returns.">
              <Input id="c-ret" type="number" min={0} max={365} value={c.returnWindowDays} onChange={(e) => setC({ ...c, returnWindowDays: Math.min(365, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} />
            </Field>
            <Field label="COD maximum order amount" htmlFor="c-cod" hint="Major units. Blank = no cap, 0 = COD off.">
              <Input id="c-cod" inputMode="decimal" value={cod} onChange={(e) => setCod(e.target.value)} placeholder="No cap" />
            </Field>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
