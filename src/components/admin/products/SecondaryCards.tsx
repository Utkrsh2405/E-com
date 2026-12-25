"use client";

import { useState } from "react";

import { Button, Card, CardBody, CardHeader, Field, Input, Select, Switch, Textarea } from "@/components/ui";
import { METAFIELD_TYPES, MAX_METAFIELDS, STATUSES, TEMPLATE_IDS, slugify } from "@/lib/products/schema";
import { AiSeoSuggest } from "./AiSuggest";
import type { EditorState, Metafield } from "./types";

type P = { s: EditorState; set: (p: Partial<EditorState>) => void; fe: Record<string, string> };

export function ShippingCard({ s, set, fe }: P) {
  return (
    <Card>
      <CardHeader title="Shipping and tax" />
      <CardBody className="space-y-4">
        <Switch checked={s.requiresShipping} onChange={(e) => set({ requiresShipping: e.target.checked })} label="This is a physical product (requires shipping)" />
        <Switch checked={s.trackInventory} onChange={(e) => set({ trackInventory: e.target.checked })} label="Track inventory" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Default weight (grams)" htmlFor="weight" hint="Variants can override this." error={fe.weight}>
            <Input id="weight" inputMode="numeric" value={s.weight} onChange={(e) => set({ weight: e.target.value.replace(/\D/g, "") })} disabled={!s.requiresShipping} />
          </Field>
          <Field label="HSN / tax code" htmlFor="hsn" hint="Used for GST rules." error={fe.hsnCode}>
            <Input id="hsn" value={s.hsnCode} maxLength={16} onChange={(e) => set({ hsnCode: e.target.value.replace(/[^0-9A-Za-z]/g, "") })} />
          </Field>
        </div>
      </CardBody>
    </Card>
  );
}

export function SeoCard({ s, set, fe, origin, aiEnabled = false }: P & { origin: string; aiEnabled?: boolean }) {
  const handle = s.slug || slugify(s.title);
  const title = s.seoTitle || s.title || "Product title";
  const desc = s.seoDescription || s.description.replace(/[#*_>\[\]()`-]/g, "").slice(0, 160) || "Add a meta description to control how this product appears in search results.";
  return (
    <Card>
      <CardHeader
        title="Search listing"
        description="Preview how this product might appear on Google."
        actions={
          <AiSeoSuggest
            task="product.seo"
            enabled={aiEnabled}
            title={s.title}
            description={s.description}
            existing={`${s.seoTitle}${s.seoDescription}`}
            onApply={(r) => set({ seoTitle: r.seoTitle.slice(0, 120), seoDescription: r.metaDescription.slice(0, 320) })}
            onTags={(tags) => set({ tags: Array.from(new Set([...s.tags, ...tags])).slice(0, 30) })}
          />
        }
      />
      <CardBody className="space-y-4">
        <div className="rounded-lg border border-border bg-surface-muted p-4">
          <p className="truncate text-xs text-muted">{origin} &rsaquo; products &rsaquo; {handle}</p>
          <p className="mt-0.5 truncate text-lg text-[#1a0dab] dark:text-[#8ab4f8]">{title.slice(0, 70)}</p>
          <p className="mt-0.5 line-clamp-2 text-sm text-muted">{desc}</p>
        </div>
        <Field label="Page title" htmlFor="seoTitle" hint={`${s.seoTitle.length}/70 recommended`} error={fe.seoTitle}>
          <Input id="seoTitle" value={s.seoTitle} maxLength={120} onChange={(e) => set({ seoTitle: e.target.value })} />
        </Field>
        <Field label="Meta description" htmlFor="seoDescription" hint={`${s.seoDescription.length}/160 recommended`} error={fe.seoDescription}>
          <Textarea id="seoDescription" rows={3} maxLength={320} value={s.seoDescription} onChange={(e) => set({ seoDescription: e.target.value })} />
        </Field>
        <Field label="URL handle" htmlFor="slug" hint="Leave blank to generate from the title. Duplicates get a numeric suffix." error={fe.slug}>
          <Input id="slug" value={s.slug} maxLength={100} onChange={(e) => set({ slug: e.target.value })} placeholder={slugify(s.title)} />
        </Field>
      </CardBody>
    </Card>
  );
}

const blank = (): Metafield => ({ key: "", label: "", type: "text", value: "" });

export function MetafieldsCard({ s, set, fe }: P) {
  const upd = (i: number, p: Partial<Metafield>) => set({ metafields: s.metafields.map((m, j) => (j === i ? { ...m, ...p } : m)) });
  return (
    <Card>
      <CardHeader
        title="Metafields"
        description="Custom fields such as material, care instructions or warranty."
        actions={s.metafields.length < MAX_METAFIELDS && <Button type="button" size="sm" variant="secondary" onClick={() => set({ metafields: [...s.metafields, blank()] })}>Add field</Button>}
      />
      <CardBody className="space-y-3">
        {s.metafields.length === 0 && <p className="text-sm text-muted">No custom fields.</p>}
        {s.metafields.map((m, i) => (
          <div key={i} className="grid grid-cols-1 gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_8rem_1.5fr_auto]">
            <div>
              <Input aria-label={`Metafield ${i + 1} key`} placeholder="key_name" value={m.key} maxLength={40} onChange={(e) => upd(i, { key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })} className="font-mono text-xs" />
              {fe[`metafields.${i}.key`] && <p role="alert" className="mt-1 text-xs text-danger">{fe[`metafields.${i}.key`]}</p>}
            </div>
            <Input aria-label={`Metafield ${i + 1} label`} placeholder="Label" value={m.label} maxLength={60} onChange={(e) => upd(i, { label: e.target.value })} />
            <Select aria-label={`Metafield ${i + 1} type`} value={m.type} onChange={(e) => upd(i, { type: e.target.value as Metafield["type"], value: "" })}>
              {METAFIELD_TYPES.map((t) => <option key={t}>{t}</option>)}
            </Select>
            <div>
              {m.type === "boolean" ? (
                <Select aria-label={`Metafield ${i + 1} value`} value={m.value} onChange={(e) => upd(i, { value: e.target.value })}><option value="">Choose</option><option value="true">True</option><option value="false">False</option></Select>
              ) : (
                <Input aria-label={`Metafield ${i + 1} value`} type={m.type === "date" ? "date" : m.type === "number" ? "number" : "text"} step="any" value={m.value} maxLength={2000} placeholder={m.type === "url" ? "https://" : "Value"} onChange={(e) => upd(i, { value: e.target.value })} />
              )}
              {fe[`metafields.${i}.value`] && <p role="alert" className="mt-1 text-xs text-danger">{fe[`metafields.${i}.value`]}</p>}
            </div>
            <Button type="button" size="sm" variant="ghost" className="text-danger" aria-label={`Remove metafield ${i + 1}`} onClick={() => set({ metafields: s.metafields.filter((_, j) => j !== i) })}>Remove</Button>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const isoToLocal = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function PublishingCard({ s, set }: Omit<P, "fe">) {
  const [now] = useState(() => Date.now());
  const future = s.publishedAt && new Date(s.publishedAt).getTime() > now;
  return (
    <Card>
      <CardHeader title="Publishing" />
      <CardBody className="space-y-5">
        <Field label="Status" htmlFor="status">
          <Select id="status" value={s.status} onChange={(e) => set({ status: e.target.value })}>
            {STATUSES.map((x) => <option key={x} value={x}>{x[0] + x.slice(1).toLowerCase()}</option>)}
          </Select>
        </Field>
        <Field label="Publish date" htmlFor="publishedAt" hint={future ? "Scheduled for the future. Keep status Active for it to go live." : "Blank = publish immediately when Active."}>
          <Input id="publishedAt" type="datetime-local" value={isoToLocal(s.publishedAt)} onChange={(e) => set({ publishedAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} />
        </Field>
        <Field label="Page template" htmlFor="templateId">
          <Select id="templateId" value={s.templateId} onChange={(e) => set({ templateId: e.target.value })}>
            {TEMPLATE_IDS.map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Field>
      </CardBody>
    </Card>
  );
}
