"use client";

import { useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Input } from "@/components/ui";
import {
  COLOR_PRESETS, MAX_OPTIONS, MAX_VARIANTS, SIZE_PRESETS, generateCombos, normalizeOptions, type ProductOption,
} from "@/lib/products/variants";

type Draft = { name: string; values: string[]; input: string };

const toDraft = (o: ProductOption): Draft => ({ name: o.name, values: o.values, input: "" });

/** Options editor (Size / Color / ...). Emits normalized options whenever they change. */
export function OptionsCard({ options, onApply }: { options: ProductOption[]; onApply: (o: ProductOption[]) => void }) {
  const [drafts, setDrafts] = useState<Draft[]>(options.map(toDraft));

  const commit = (next: Draft[]) => {
    setDrafts(next);
    onApply(normalizeOptions(next.map((d) => ({ name: d.name, values: d.values }))));
  };
  const patch = (i: number, p: Partial<Draft>) => commit(drafts.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const addValues = (i: number, raw: string) => {
    const incoming = raw.split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean);
    if (!incoming.length) return patch(i, { input: "" });
    const have = new Set(drafts[i].values.map((v) => v.toLowerCase()));
    const merged = [...drafts[i].values];
    for (const v of incoming) if (!have.has(v.toLowerCase())) { have.add(v.toLowerCase()); merged.push(v); }
    patch(i, { values: merged, input: "" });
  };

  const normalized = normalizeOptions(drafts.map((d) => ({ name: d.name, values: d.values })));
  const total = normalized.length ? normalized.reduce((n, o) => n * o.values.length, 1) : 1;
  const gen = generateCombos(normalized);
  const nameClash = new Set(drafts.map((d) => d.name.trim().toLowerCase())).size !== drafts.length;

  return (
    <Card>
      <CardHeader
        title="Options"
        description="Add options like Size or Color; variants are generated for every combination."
        actions={
          drafts.length < MAX_OPTIONS && (
            <Button type="button" size="sm" variant="secondary" onClick={() => commit([...drafts, { name: drafts.length === 0 ? "Size" : drafts.length === 1 ? "Color" : "Material", values: [], input: "" }])}>
              Add option
            </Button>
          )
        }
      />
      <CardBody className="space-y-5">
        {drafts.length === 0 && <p className="text-sm text-muted">This product has a single default variant. Add an option to sell it in sizes, colors or other variations.</p>}
        {drafts.map((d, i) => {
          const isSize = /size/i.test(d.name);
          const isColor = /colou?r/i.test(d.name);
          const presets = isSize ? SIZE_PRESETS : isColor ? COLOR_PRESETS : null;
          return (
            <div key={i} className="rounded-lg border border-border p-3">
              <div className="flex items-center gap-2">
                <Input aria-label={`Option ${i + 1} name`} value={d.name} maxLength={30} placeholder="Option name (Size, Color...)" onChange={(e) => patch(i, { name: e.target.value })} className="max-w-56" list="option-name-presets" />
                <Button type="button" size="sm" variant="ghost" className="ml-auto text-danger" onClick={() => commit(drafts.filter((_, j) => j !== i))}>Remove</Button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {d.values.map((v) => (
                  <span key={v} className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-xs ring-1 ring-border">
                    {v}
                    <button type="button" aria-label={`Remove value ${v}`} className="text-muted hover:text-danger" onClick={() => patch(i, { values: d.values.filter((x) => x !== v) })}>x</button>
                  </span>
                ))}
                <input
                  aria-label={`Values for ${d.name || `option ${i + 1}`}`}
                  value={d.input}
                  placeholder={d.values.length ? "Add another value" : "Type a value, press Enter"}
                  className="min-w-32 flex-1 bg-transparent px-1 py-1 text-sm outline-none"
                  onChange={(e) => (/[,;\n]/.test(e.target.value) ? addValues(i, e.target.value) : patch(i, { input: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addValues(i, d.input); } else if (e.key === "Backspace" && !d.input && d.values.length) patch(i, { values: d.values.slice(0, -1) }); }}
                  onBlur={() => d.input.trim() && addValues(i, d.input)}
                  onPaste={(e) => { const t = e.clipboardData.getData("text"); if (/[,;\n]/.test(t)) { e.preventDefault(); addValues(i, t); } }}
                />
              </div>
              {presets && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-muted">Quick presets:</span>
                  {Object.entries(presets).map(([label, vals]) => (
                    <button key={label} type="button" className="rounded-md border border-border px-2 py-0.5 hover:bg-surface-muted" onClick={() => addValues(i, vals.join(","))}>{label}</button>
                  ))}
                  {d.values.length > 0 && <button type="button" className="text-muted underline" onClick={() => patch(i, { values: [] })}>Clear</button>}
                </div>
              )}
            </div>
          );
        })}
        <datalist id="option-name-presets"><option value="Size" /><option value="Color" /><option value="Material" /><option value="Style" /><option value="Pack size" /></datalist>
        {nameClash && <Alert tone="warning">Option names must be unique; duplicates are ignored.</Alert>}
        {normalized.length > 0 && (
          <p className="text-sm text-muted">
            {total} combination{total === 1 ? "" : "s"}
            {gen.truncated && <span className="text-danger"> - only the first {MAX_VARIANTS} will be created. Remove some values.</span>}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
