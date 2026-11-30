"use client";

import { useActionState, useState } from "react";
import { Button, Card, CardBody, CardHeader } from "@/components/ui";
import { FormMsg } from "@/components/ui/content";
import { saveDesignDefaultsForm } from "@/lib/design/actions";
import type { DesignDefaults } from "@/lib/design/constants";

type Opt = { id: string; label: string; desc: string };

const PRODUCT: Opt[] = [
  { id: "default", label: "Default", desc: "Image left, details right" },
  { id: "sticky-gallery", label: "Sticky gallery", desc: "Stacked images, sticky buy box" },
  { id: "full-bleed-hero", label: "Full-bleed hero", desc: "Large hero image above details" },
  { id: "split-screen", label: "Split screen", desc: "Half image, half content" },
];
const COLLECTION: Opt[] = [
  { id: "default", label: "Default", desc: "Standard product grid" },
  { id: "grid-4", label: "4-column grid", desc: "Dense four-up grid" },
  { id: "editorial-lookbook", label: "Editorial lookbook", desc: "Large mixed-size tiles" },
  { id: "sidebar-filter", label: "Sidebar filter", desc: "Filters left, grid right" },
];

const b = "bg-border-strong";
function Thumb({ kind, id }: { kind: "product" | "collection"; id: string }) {
  const box = "h-24 w-full rounded-md border border-border bg-surface p-1.5";
  if (kind === "product") {
    if (id === "sticky-gallery")
      return (<div className={`${box} flex gap-1`}><div className="flex flex-1 flex-col gap-1"><div className={`${b} flex-1`} /><div className={`${b} flex-1`} /></div><div className="w-1/3 self-start bg-muted p-1"><div className="h-6" /></div></div>);
    if (id === "full-bleed-hero")
      return (<div className={`${box} flex flex-col gap-1`}><div className={`${b} h-2/3`} /><div className="flex flex-1 gap-1"><div className="w-2/3 bg-border" /><div className="flex-1 bg-muted" /></div></div>);
    if (id === "split-screen")
      return (<div className={`${box} flex gap-0 p-0`}><div className={`${b} w-1/2`} /><div className="flex w-1/2 flex-col justify-center gap-1 p-2"><div className="h-2 bg-muted" /><div className="h-2 bg-border" /><div className="h-2 w-2/3 bg-border" /></div></div>);
    return (<div className={`${box} flex gap-1`}><div className={`${b} w-1/2`} /><div className="flex flex-1 flex-col gap-1"><div className="h-2 bg-muted" /><div className="h-2 bg-border" /><div className="h-2 w-2/3 bg-border" /></div></div>);
  }
  if (id === "grid-4")
    return (<div className={`${box} grid grid-cols-4 gap-1`}>{Array.from({ length: 8 }, (_, i) => <div key={i} className={b} />)}</div>);
  if (id === "editorial-lookbook")
    return (<div className={`${box} grid grid-cols-3 grid-rows-2 gap-1`}><div className={`${b} col-span-2 row-span-2`} /><div className={b} /><div className={b} /></div>);
  if (id === "sidebar-filter")
    return (<div className={`${box} flex gap-1`}><div className="w-1/4 space-y-1 bg-surface-muted p-1"><div className="h-1.5 bg-border-strong" /><div className="h-1.5 bg-border-strong" /><div className="h-1.5 bg-border-strong" /></div><div className="grid flex-1 grid-cols-3 gap-1">{Array.from({ length: 6 }, (_, i) => <div key={i} className={b} />)}</div></div>);
  return (<div className={`${box} grid grid-cols-3 gap-1`}>{Array.from({ length: 6 }, (_, i) => <div key={i} className={b} />)}</div>);
}

function Picker({ name, kind, options, value, onChange }: { name: string; kind: "product" | "collection"; options: Opt[]; value: string; onChange: (v: string) => void }) {
  return (
    <Card>
      <CardHeader title={`${kind === "product" ? "Product" : "Collection"} pages`} description="Pick the default layout." />
      <CardBody>
        <fieldset>
          <legend className="sr-only">{kind} page template</legend>
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
            {options.map((o) => (
              <label
                key={o.id}
                className={`block cursor-pointer rounded-lg border p-2.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring ${
                  value === o.id ? "border-accent bg-accent-soft ring-1 ring-accent" : "border-border hover:border-border-strong"
                }`}
              >
                <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} className="sr-only" />
                <Thumb kind={kind} id={o.id} />
                <div className="mt-2 text-sm font-medium text-text">{o.label}</div>
                <div className="text-xs text-muted">{o.desc}</div>
              </label>
            ))}
          </div>
        </fieldset>
      </CardBody>
    </Card>
  );
}

export function DesignForm({ initial }: { initial: DesignDefaults }) {
  const [product, setProduct] = useState<string>(initial.product);
  const [collection, setCollection] = useState<string>(initial.collection);
  const [state, action, pending] = useActionState(saveDesignDefaultsForm, undefined);
  return (
    <form action={action} className="space-y-6">
      <Picker name="product" kind="product" options={PRODUCT} value={product} onChange={setProduct} />
      <Picker name="collection" kind="collection" options={COLLECTION} value={collection} onChange={setCollection} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>{pending ? "Saving..." : "Save defaults"}</Button>
        <FormMsg ok={state?.ok ? "Saved. Storefront updated." : undefined} error={state?.error} />
      </div>
    </form>
  );
}
