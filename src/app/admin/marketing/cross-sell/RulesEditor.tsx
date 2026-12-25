"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveCrossSellRules, searchProductsForRules } from "@/lib/marketing/actions";
import type { CrossSellRule } from "@/lib/marketing/crosssell-core";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Switch } from "@/components/ui";

type Titles = Record<string, string>;

function Picker({ label, ids, titles, onAdd, onRemove, onTitle }: { label: string; ids: string[]; titles: Titles; onAdd: (id: string) => void; onRemove: (id: string) => void; onTitle: (id: string, t: string) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ id: string; title: string }[]>([]);
  const seq = useRef(0);
  useEffect(() => {
    const n = ++seq.current;
    const t = setTimeout(async () => {
      if (q.trim().length < 2) return setRes([]);
      try {
        const r = await searchProductsForRules(q);
        if (n === seq.current) setRes(r);
      } catch {
        if (n === seq.current) setRes([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="space-y-2">
      <p className="text-[13px] font-medium">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {ids.map((id) => (
          <span key={id} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs">
            {titles[id] ?? "Unknown product"}
            <button type="button" aria-label={`Remove ${titles[id] ?? "product"}`} className="text-muted hover:text-danger" onClick={() => onRemove(id)}>x</button>
          </span>
        ))}
        {ids.length === 0 && <span className="text-xs text-muted">None selected</span>}
      </div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products to add..." aria-label={`Search products for ${label}`} />
      {res.length > 0 && (
        <ul className="max-h-40 overflow-auto rounded-lg border border-border bg-surface text-sm">
          {res.filter((r) => !ids.includes(r.id)).map((r) => (
            <li key={r.id}><button type="button" className="block w-full px-3 py-1.5 text-left hover:bg-surface-muted" onClick={() => { onTitle(r.id, r.title); onAdd(r.id); setQ(""); setRes([]); }}>{r.title}</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function RulesEditor({ initial, titles: initialTitles }: { initial: CrossSellRule[]; titles: Titles }) {
  const [rules, setRules] = useState<CrossSellRule[]>(initial);
  const [titles, setTitles] = useState<Titles>(initialTitles);
  const [state, action, pending] = useActionState(saveCrossSellRules, undefined);
  const patch = (i: number, p: Partial<CrossSellRule>) => setRules((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const addRule = () =>
    setRules((r) => [...r, { id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: "", enabled: true, whenProductIds: [], suggestProductIds: [], priority: 100 }]);
  const invalid = rules.some((r) => r.whenProductIds.length === 0 || r.suggestProductIds.length === 0);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="payload" value={JSON.stringify(rules)} />
      {rules.length === 0 && <Alert tone="info">No rules yet. Add one to start suggesting add-ons in the cart and checkout.</Alert>}
      {rules.map((r, i) => (
        <Card key={r.id}>
          <CardHeader
            title={r.name || `Rule ${i + 1}`}
            actions={<Button size="sm" variant="ghost" onClick={() => setRules((x) => x.filter((_, k) => k !== i))}>Delete</Button>}
          />
          <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Name" htmlFor={`n-${r.id}`}><Input id={`n-${r.id}`} maxLength={80} value={r.name} onChange={(e) => patch(i, { name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 items-end gap-3">
              <Field label="Priority" htmlFor={`pr-${r.id}`} hint="Lower runs first"><Input id={`pr-${r.id}`} type="number" min={0} max={1000} value={r.priority} onChange={(e) => patch(i, { priority: Math.max(0, Math.min(1000, Number(e.target.value) || 0)) })} /></Field>
              <Switch checked={r.enabled} onChange={(e) => patch(i, { enabled: e.target.checked })} label="Enabled" />
            </div>
            <Picker label="When the cart contains any of" ids={r.whenProductIds} titles={titles} onTitle={(id, t) => setTitles((x) => ({ ...x, [id]: t }))} onAdd={(id) => patch(i, { whenProductIds: [...r.whenProductIds, id].slice(0, 50) })} onRemove={(id) => patch(i, { whenProductIds: r.whenProductIds.filter((x) => x !== id) })} />
            <Picker label="Suggest" ids={r.suggestProductIds} titles={titles} onTitle={(id, t) => setTitles((x) => ({ ...x, [id]: t }))} onAdd={(id) => patch(i, { suggestProductIds: [...r.suggestProductIds, id].slice(0, 20) })} onRemove={(id) => patch(i, { suggestProductIds: r.suggestProductIds.filter((x) => x !== id) })} />
          </CardBody>
        </Card>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={addRule} disabled={rules.length >= 100}>Add rule</Button>
        <Button type="submit" variant="primary" loading={pending} disabled={invalid}>Save rules</Button>
        {invalid && <span className="text-xs text-muted">Every rule needs at least one trigger and one suggestion.</span>}
        {state?.ok && <Alert tone="success" className="flex-1">{state.ok}</Alert>}
        {state?.error && <Alert tone="danger" className="flex-1">{state.error}</Alert>}
      </div>
    </form>
  );
}
