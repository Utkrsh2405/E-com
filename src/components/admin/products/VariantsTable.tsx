"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Input, Select } from "@/components/ui";
import { checkSkus, generateSkus } from "@/lib/products/helper-actions";
import { MAX_VARIANTS, missingCombos, variantTitle, comboKey, type ProductOption } from "@/lib/products/variants";
import { VariantBulkBar } from "./VariantBulkBar";
import type { EditorState, MediaItem, VariantState } from "./types";

type Props = {
  s: EditorState;
  setVariants: (fn: (v: VariantState[]) => VariantState[]) => void;
  restore: (combo: string[]) => void;
  restoreAll: () => void;
  removeVariant: (key: string) => void;
  fe: Record<string, string>;
  /** Stock inputs are disabled for products that do not track inventory. */
};

const cell = "h-9 px-2 text-sm";

function label(v: VariantState, opts: ProductOption[]) {
  return opts.length ? variantTitle([v.option1 ?? "", v.option2 ?? "", v.option3 ?? ""].slice(0, opts.length)) : "Default variant";
}

export function VariantsTable({ s, setVariants, restore, restoreAll, removeVariant, fe }: Props) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [taken, setTaken] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const opts = s.options;
  const media: MediaItem[] = s.media;

  const dupes = useMemo(() => {
    const c = new Map<string, number>();
    for (const v of s.variants) if (v.sku.trim()) c.set(v.sku.trim(), (c.get(v.sku.trim()) ?? 0) + 1);
    return new Set([...c].filter(([, n]) => n > 1).map(([k]) => k));
  }, [s.variants]);

  // Live uniqueness check against other products (debounced).
  const skuKey = s.variants.map((v) => v.sku.trim()).filter(Boolean).join("\u0001");
  useEffect(() => {
    const list = skuKey ? skuKey.split("\u0001") : [];
    if (!list.length) return;
    const t = setTimeout(() => {
      checkSkus(list.slice(0, 100), s.id).then((r) => setTaken(new Set(r.taken))).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [skuKey, s.id]);

  const missing = useMemo(() => (opts.length ? missingCombos(s.variants, opts) : []), [s.variants, opts]);
  const patch = (key: string, p: Partial<VariantState>) => setVariants((vs) => vs.map((v) => (v.key === key ? { ...v, ...p } : v)));
  const targets = (all = false) => (all || sel.size === 0 ? s.variants : s.variants.filter((v) => sel.has(v.key)));

  async function genSkus(mode: "empty" | "all", only?: string) {
    setBusy(true);
    setMsg("");
    try {
      let rows = only ? s.variants.filter((v) => v.key === only) : targets();
      if (mode === "empty") rows = rows.filter((v) => !v.sku.trim());
      if (!rows.length) { setMsg("Every selected variant already has a SKU."); return; }
      const rowKeys = new Set(rows.map((r) => r.key));
      const reserved = s.variants.filter((v) => !rowKeys.has(v.key) && v.sku.trim()).map((v) => v.sku.trim());
      const res = await generateSkus(
        { title: s.title || "Product", vendor: s.vendor || undefined, productId: s.id, variants: rows.map((r) => ({ options: [r.option1, r.option2, r.option3].filter((x): x is string => !!x) })) },
        reserved,
      );
      if ("error" in res) { setMsg(res.error); return; }
      const bySku = new Map(rows.map((r, i) => [r.key, res.skus[i]]));
      setVariants((vs) => vs.map((v) => (bySku.has(v.key) ? { ...v, sku: bySku.get(v.key)! } : v)));
      setMsg(`Generated ${res.skus.length} SKU${res.skus.length === 1 ? "" : "s"}.`);
    } catch {
      setMsg("SKU generation failed.");
    } finally {
      setBusy(false);
    }
  }

  const bulkApply = (fn: (v: VariantState) => Partial<VariantState>) => {
    const keys = new Set(targets().map((v) => v.key));
    setVariants((vs) => vs.map((v) => (keys.has(v.key) ? { ...v, ...fn(v) } : v)));
  };

  const allSel = sel.size === s.variants.length && s.variants.length > 0;
  const tracked = s.trackInventory;

  return (
    <Card>
      <CardHeader
        title="Variants"
        description={`${s.variants.length} of ${MAX_VARIANTS} variants. Each has its own SKU, price and stock.`}
        actions={
          sel.size > 0 && opts.length > 0 && s.variants.length > sel.size ? (
            <Button type="button" size="sm" variant="ghost" className="text-danger" onClick={() => { sel.forEach(removeVariant); setSel(new Set()); }}>
              Remove {sel.size}
            </Button>
          ) : undefined
        }
      />
      <CardBody className="space-y-3">
        {fe.variants && <Alert tone="danger">{fe.variants}</Alert>}
        <VariantBulkBar count={sel.size} scope={sel.size ? "selected" : "all"} apply={bulkApply} onGenerateSkus={(m) => void genSkus(m)} busy={busy} />
        {msg && <p className="text-xs text-muted" role="status">{msg}</p>}
      </CardBody>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[72rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-y border-border bg-surface-muted text-xs font-medium uppercase tracking-wide text-muted">
              <th className="w-8 px-3 py-2"><input type="checkbox" aria-label="Select all variants" className="accent-[var(--accent)]" checked={allSel} onChange={(e) => setSel(e.target.checked ? new Set(s.variants.map((v) => v.key)) : new Set())} /></th>
              <th className="px-3 py-2">Variant</th>
              <th className="px-3 py-2">SKU</th>
              <th className="px-3 py-2">Price</th>
              <th className="px-3 py-2">Compare-at</th>
              <th className="px-3 py-2">Cost</th>
              <th className="px-3 py-2">Stock</th>
              <th className="px-3 py-2">Barcode</th>
              <th className="px-3 py-2">Weight g</th>
              <th className="px-3 py-2" title="Allow purchase when out of stock">Backorder</th>
              <th className="px-3 py-2">Image</th>
              <th className="px-3 py-2"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {s.variants.map((v, i) => {
              const p = (f: string) => fe[`variants.${i}.${f}`];
              const skuBad = dupes.has(v.sku.trim()) ? "Duplicate SKU in this product" : taken.has(v.sku.trim()) ? "SKU used by another product" : p("sku");
              return (
                <tr key={v.key} className="align-top">
                  <td className="px-3 py-2"><input type="checkbox" aria-label={`Select ${label(v, opts)}`} className="mt-2.5 accent-[var(--accent)]" checked={sel.has(v.key)} onChange={(e) => setSel((x) => { const n = new Set(x); if (e.target.checked) n.add(v.key); else n.delete(v.key); return n; })} /></td>
                  <td className="min-w-32 px-3 py-2 pt-3 font-medium">{label(v, opts)}{v.id ? "" : <span className="ml-1 rounded bg-accent/10 px-1 text-[10px] text-accent">new</span>}</td>
                  <td className="w-44 px-3 py-2">
                    <div className="flex gap-1">
                      <Input aria-label={`SKU, ${label(v, opts)}`} value={v.sku} maxLength={64} onChange={(e) => patch(v.key, { sku: e.target.value })} aria-invalid={skuBad ? true : undefined} className={`${cell} font-mono text-xs`} />
                      <Button type="button" size="sm" variant="ghost" title="Generate SKU" aria-label={`Generate SKU for ${label(v, opts)}`} disabled={busy} onClick={() => void genSkus("all", v.key)}>Gen</Button>
                    </div>
                    {skuBad && <p role="alert" className="mt-1 text-xs text-danger">{skuBad}</p>}
                  </td>
                  <td className="w-28 px-3 py-2"><Input aria-label={`Price, ${label(v, opts)}`} inputMode="decimal" value={v.price} onChange={(e) => patch(v.key, { price: e.target.value })} aria-invalid={p("price") ? true : undefined} className={`${cell} tabular-nums`} />{p("price") && <p role="alert" className="mt-1 text-xs text-danger">{p("price")}</p>}</td>
                  <td className="w-28 px-3 py-2"><Input aria-label={`Compare-at, ${label(v, opts)}`} inputMode="decimal" value={v.compare} onChange={(e) => patch(v.key, { compare: e.target.value })} aria-invalid={p("compare") ? true : undefined} className={`${cell} tabular-nums`} /></td>
                  <td className="w-24 px-3 py-2"><Input aria-label={`Cost, ${label(v, opts)}`} inputMode="decimal" value={v.cost} onChange={(e) => patch(v.key, { cost: e.target.value })} className={`${cell} tabular-nums`} /></td>
                  <td className="w-24 px-3 py-2"><Input aria-label={`Stock, ${label(v, opts)}`} inputMode="numeric" value={v.stock} disabled={!tracked} onChange={(e) => patch(v.key, { stock: e.target.value.replace(/\D/g, "") })} className={`${cell} tabular-nums`} /></td>
                  <td className="w-32 px-3 py-2"><Input aria-label={`Barcode, ${label(v, opts)}`} value={v.barcode} maxLength={64} onChange={(e) => patch(v.key, { barcode: e.target.value })} className={cell} /></td>
                  <td className="w-24 px-3 py-2"><Input aria-label={`Weight, ${label(v, opts)}`} inputMode="numeric" placeholder={s.weight || ""} value={v.weight} onChange={(e) => patch(v.key, { weight: e.target.value.replace(/\D/g, "") })} className={`${cell} tabular-nums`} /></td>
                  <td className="px-3 py-2 text-center"><input type="checkbox" aria-label={`Allow backorder, ${label(v, opts)}`} className="mt-2.5 accent-[var(--accent)]" checked={v.allowBackorder} onChange={(e) => patch(v.key, { allowBackorder: e.target.checked })} /></td>
                  <td className="w-32 px-3 py-2">
                    <Select aria-label={`Image, ${label(v, opts)}`} value={v.imageMediaId ?? ""} onChange={(e) => patch(v.key, { imageMediaId: e.target.value || null })} className={cell} disabled={media.length === 0}>
                      <option value="">{media.length ? "Default" : "No images"}</option>
                      {media.map((m, mi) => <option key={m.mediaId} value={m.mediaId}>Image {mi + 1}</option>)}
                    </Select>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {opts.length > 0 && s.variants.length > 1 && (
                      <Button type="button" size="sm" variant="ghost" className="text-danger" aria-label={`Remove ${label(v, opts)}`} onClick={() => removeVariant(v.key)}>Remove</Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {missing.length > 0 && (
        <CardBody className="border-t border-border">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted">{missing.length} combination{missing.length === 1 ? "" : "s"} not added:</span>
            {missing.slice(0, 12).map((c) => (
              <button key={comboKey(c)} type="button" className="rounded-md border border-border px-2 py-0.5 hover:bg-surface-muted" onClick={() => restore(c)}>+ {variantTitle(c)}</button>
            ))}
            {missing.length > 12 && <span className="text-muted">and {missing.length - 12} more</span>}
            <Button type="button" size="sm" variant="secondary" onClick={restoreAll}>Add all</Button>
          </div>
        </CardBody>
      )}
    </Card>
  );
}
