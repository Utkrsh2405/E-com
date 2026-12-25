"use client";

import { useActionState, useState } from "react";
import { saveMarketingConfig } from "@/lib/marketing/actions";
import type { MarketingConfig } from "@/lib/marketing/config";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Select, Switch, Textarea } from "@/components/ui";

type Sec = "popup" | "freeShippingBar" | "reminderBar";

export default function PopupsForm({ initial }: { initial: MarketingConfig }) {
  const [cfg, setCfg] = useState<MarketingConfig>(initial);
  const [state, action, pending] = useActionState(saveMarketingConfig, undefined);
  const set = <S extends Sec, K extends keyof MarketingConfig[S]>(s: S, k: K, v: MarketingConfig[S][K]) =>
    setCfg((c) => ({ ...c, [s]: { ...c[s], [k]: v } }));
  const { popup, freeShippingBar: bar, reminderBar: rem } = cfg;

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="payload" value={JSON.stringify(cfg)} />

      <Card>
        <CardHeader title="Email-capture popup" description="Shown once per visitor per frequency window. Subscribers are listed under Marketing > Subscribers." />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Switch checked={popup.enabled} onChange={(e) => set("popup", "enabled", e.target.checked)} label="Enable popup" /></div>
          <Field label="Trigger" htmlFor="p-trigger">
            <Select id="p-trigger" value={popup.trigger} onChange={(e) => set("popup", "trigger", e.target.value as typeof popup.trigger)}>
              <option value="both">Exit intent or timer (whichever first)</option>
              <option value="exit">Exit intent only (mobile: scroll up fast)</option>
              <option value="timed">Timer only</option>
            </Select>
          </Field>
          <Field label="Delay (seconds)" htmlFor="p-delay" hint="Used by the timer trigger"><Input id="p-delay" type="number" min={3} max={300} value={popup.delaySec} onChange={(e) => set("popup", "delaySec", Number(e.target.value) || 3)} /></Field>
          <Field label="Headline" htmlFor="p-title"><Input id="p-title" maxLength={80} value={popup.title} onChange={(e) => set("popup", "title", e.target.value)} /></Field>
          <Field label="Button label" htmlFor="p-btn"><Input id="p-btn" maxLength={30} value={popup.buttonLabel} onChange={(e) => set("popup", "buttonLabel", e.target.value)} /></Field>
          <div className="sm:col-span-2"><Field label="Body text" htmlFor="p-body"><Textarea id="p-body" rows={2} maxLength={240} value={popup.body} onChange={(e) => set("popup", "body", e.target.value)} /></Field></div>
          <Field label="Success message" htmlFor="p-ok"><Input id="p-ok" maxLength={160} value={popup.successMessage} onChange={(e) => set("popup", "successMessage", e.target.value)} /></Field>
          <Field label="Discount code to reveal" htmlFor="p-code" hint="Optional. Create it under Discounts first."><Input id="p-code" maxLength={40} value={popup.incentiveCode} onChange={(e) => set("popup", "incentiveCode", e.target.value.toUpperCase())} /></Field>
          <Field label="Show again after (days)" htmlFor="p-freq"><Input id="p-freq" type="number" min={1} max={365} value={popup.frequencyDays} onChange={(e) => set("popup", "frequencyDays", Number(e.target.value) || 1)} /></Field>
          <div className="flex flex-col justify-end gap-2">
            <Switch checked={popup.homeOnly} onChange={(e) => set("popup", "homeOnly", e.target.checked)} label="Home page only" />
            <Switch checked={popup.showOnMobile} onChange={(e) => set("popup", "showOnMobile", e.target.checked)} label="Show on mobile" />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Free-shipping progress bar" description="Slim bar that tracks the cart toward your free-shipping threshold. Use {amount} (remaining) and {threshold}." />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Switch checked={bar.enabled} onChange={(e) => set("freeShippingBar", "enabled", e.target.checked)} label="Enable bar" /></div>
          <Field label="Threshold (major units)" htmlFor="b-thr" hint="e.g. 999 for 999.00"><Input id="b-thr" type="number" min={0} step="0.01" value={bar.thresholdPaise / 100} onChange={(e) => set("freeShippingBar", "thresholdPaise", Math.max(0, Math.round(Number(e.target.value) * 100) || 0))} /></Field>
          <Field label="Currency" htmlFor="b-cur" hint="Shown only when the cart is in this currency"><Input id="b-cur" maxLength={3} value={bar.currency} onChange={(e) => set("freeShippingBar", "currency", e.target.value.toUpperCase())} /></Field>
          <Field label="Empty cart text" htmlFor="b-e"><Input id="b-e" maxLength={120} value={bar.emptyText} onChange={(e) => set("freeShippingBar", "emptyText", e.target.value)} /></Field>
          <Field label="In-progress text" htmlFor="b-p"><Input id="b-p" maxLength={120} value={bar.progressText} onChange={(e) => set("freeShippingBar", "progressText", e.target.value)} /></Field>
          <Field label="Unlocked text" htmlFor="b-d"><Input id="b-d" maxLength={120} value={bar.doneText} onChange={(e) => set("freeShippingBar", "doneText", e.target.value)} /></Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Discount reminder bar" description="Announcement strip reminding shoppers of a code. Use {code} in the text." />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Switch checked={rem.enabled} onChange={(e) => set("reminderBar", "enabled", e.target.checked)} label="Enable bar" /></div>
          <Field label="Text" htmlFor="r-text"><Input id="r-text" maxLength={160} value={rem.text} onChange={(e) => set("reminderBar", "text", e.target.value)} /></Field>
          <Field label="Code" htmlFor="r-code"><Input id="r-code" maxLength={40} value={rem.code} onChange={(e) => set("reminderBar", "code", e.target.value.toUpperCase())} /></Field>
          <Field label="Link (optional)" htmlFor="r-href" hint="/relative path or https:// URL"><Input id="r-href" maxLength={300} value={rem.href} onChange={(e) => set("reminderBar", "href", e.target.value)} /></Field>
          <div className="flex items-end"><Switch checked={rem.dismissible} onChange={(e) => set("reminderBar", "dismissible", e.target.checked)} label="Visitors can dismiss" /></div>
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" loading={pending}>Save changes</Button>
        {state?.ok && <Alert tone="success" className="flex-1">{state.ok}</Alert>}
        {state?.error && <Alert tone="danger" className="flex-1">{state.error}</Alert>}
      </div>
    </form>
  );
}
