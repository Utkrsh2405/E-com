"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Alert, Button, Card, CardBody, CardHeader, Input, Select } from "@/components/ui";
import { convertPrice, formatMinor } from "@/lib/products/market-preview";
import { paiseToRupees, rupeesToPaise } from "@/lib/products/schema";
import { adjustMinor, variantTitle } from "@/lib/products/variants";
import type { EditorState, MarketCell, MarketInfo, VariantState } from "./types";

/** Variants x markets grid of explicit prices. Empty cells fall back to the auto-converted price. */
export function MarketPricingCard({ s, markets, setVariants, canManageMarkets, fe }: {
  s: EditorState;
  markets: MarketInfo[];
  setVariants: (fn: (v: VariantState[]) => VariantState[]) => void;
  canManageMarkets: boolean;
  fe: Record<string, string>;
}) {
  const cols = useMemo(() => markets.filter((m) => !m.isPrimary), [markets]);
  const [pct, setPct] = useState("");
  const [target, setTarget] = useState("");
  const [err, setErr] = useState("");

  if (markets.length === 0) {
    return (
      <Card>
        <CardHeader title="Markets and pricing" description="Sell in different countries with their own prices and currencies." />
        <CardBody>
          <p className="text-sm text-muted">No active markets yet. Create a market (for example USA or Europe) to set country-wise prices here.</p>
          {canManageMarkets ? (
            <Link href="/admin/markets" className="mt-3 inline-flex h-9 items-center rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground hover:opacity-90">Create a market</Link>
          ) : (
            <p className="mt-2 text-xs text-muted">Ask an admin with markets access to create one.</p>
          )}
        </CardBody>
      </Card>
    );
  }
  if (cols.length === 0) {
    return (
      <Card>
        <CardHeader title="Markets and pricing" />
        <CardBody><p className="text-sm text-muted">Only the primary market ({markets[0].name}) is active. Add another market to price per country.</p></CardBody>
      </Card>
    );
  }

  const setCell = (key: string, marketId: string, p: Partial<MarketCell>) =>
    setVariants((vs) => vs.map((v) => (v.key === key ? { ...v, market: { ...v.market, [marketId]: { ...(v.market[marketId] ?? { price: "", compare: "" }), ...p } } } : v)));

  const targets = target ? cols.filter((m) => m.id === target) : cols;

  function copyFromBase() {
    setErr("");
    setVariants((vs) =>
      vs.map((v) => {
        const market = { ...v.market };
        for (const m of targets) market[m.id] = { price: v.price, compare: v.compare };
        return { ...v, market };
      }),
    );
  }
  function adjustAll() {
    const n = Number(pct);
    if (!Number.isFinite(n) || n < -100 || n > 1000) return setErr("Enter a percentage between -100 and 1000");
    setErr("");
    setVariants((vs) =>
      vs.map((v) => {
        const market = { ...v.market };
        for (const m of targets) {
          const cur = rupeesToPaise(market[m.id]?.price || "");
          if (cur !== null) market[m.id] = { ...market[m.id], price: paiseToRupees(adjustMinor(cur, n)) };
        }
        return { ...v, market };
      }),
    );
  }
  function fillAuto() {
    setVariants((vs) =>
      vs.map((v) => {
        const base = rupeesToPaise(v.price);
        const market = { ...v.market };
        if (base !== null)
          for (const m of targets) {
            const c = convertPrice(base, m);
            if (c !== null) market[m.id] = { price: paiseToRupees(c), compare: market[m.id]?.compare ?? "" };
          }
        return { ...v, market };
      }),
    );
  }
  function clearAll() {
    setVariants((vs) => vs.map((v) => { const market = { ...v.market }; for (const m of targets) delete market[m.id]; return { ...v, market }; }));
  }

  return (
    <Card>
      <CardHeader title="Markets and pricing" description="Explicit prices override the automatic conversion. Leave a cell empty to use the converted price." />
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface-muted p-3">
          <Select aria-label="Apply to market" value={target} onChange={(e) => setTarget(e.target.value)} className="h-9 w-44">
            <option value="">All markets</option>
            {cols.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.currency})</option>)}
          </Select>
          <Button type="button" size="sm" variant="secondary" onClick={copyFromBase}>Copy from base</Button>
          <Button type="button" size="sm" variant="secondary" onClick={fillAuto}>Fill with converted</Button>
          <Input aria-label="Adjust percent" placeholder="+/- %" value={pct} onChange={(e) => setPct(e.target.value)} className="h-9 w-24" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); adjustAll(); } }} />
          <Button type="button" size="sm" variant="secondary" onClick={adjustAll}>Apply +/- % to all</Button>
          <Button type="button" size="sm" variant="ghost" className="text-danger" onClick={clearAll}>Clear</Button>
        </div>
        {err && <Alert tone="danger">{err}</Alert>}
        {fe.market && <Alert tone="danger">{fe.market}</Alert>}
        {cols.some((m) => m.fxRate === null) && <p className="text-xs text-muted">Markets without an exchange rate cannot auto-convert; set explicit prices for them.</p>}
      </CardBody>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm" style={{ minWidth: `${24 + cols.length * 14}rem` }}>
          <thead>
            <tr className="border-y border-border bg-surface-muted text-xs font-medium uppercase tracking-wide text-muted">
              <th className="px-3 py-2">Variant</th>
              <th className="px-3 py-2">Base (INR)</th>
              {cols.map((m) => <th key={m.id} className="px-3 py-2">{m.name} <span className="normal-case text-muted">({m.currency})</span></th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {s.variants.map((v) => {
              const base = rupeesToPaise(v.price);
              const baseCmp = rupeesToPaise(v.compare);
              const title = s.options.length ? variantTitle([v.option1 ?? "", v.option2 ?? "", v.option3 ?? ""]) : "Default variant";
              return (
                <tr key={v.key} className="align-top">
                  <td className="px-3 py-2 pt-3 font-medium">{title}</td>
                  <td className="px-3 py-2 pt-3 tabular-nums text-muted">{base !== null ? formatMinor(base, "INR") : "-"}</td>
                  {cols.map((m) => {
                    const c = v.market[m.id] ?? { price: "", compare: "" };
                    const auto = base !== null ? convertPrice(base, m) : null;
                    const autoCmp = baseCmp !== null ? convertPrice(baseCmp, m) : null;
                    return (
                      <td key={m.id} className="px-3 py-2">
                        <div className="flex gap-1.5">
                          <Input aria-label={`${m.name} price, ${title}`} inputMode="decimal" value={c.price} placeholder={auto !== null ? paiseToRupees(auto) : "price"} onChange={(e) => setCell(v.key, m.id, { price: e.target.value })} className="h-9 w-24 px-2 text-sm tabular-nums" />
                          <Input aria-label={`${m.name} compare-at, ${title}`} inputMode="decimal" value={c.compare} placeholder={autoCmp !== null ? paiseToRupees(autoCmp) : "compare"} onChange={(e) => setCell(v.key, m.id, { compare: e.target.value })} className="h-9 w-24 px-2 text-sm tabular-nums" />
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {c.price !== "" ? "Explicit" : auto !== null ? `Auto ${formatMinor(auto, m.currency)}` : "No price"}
                        </p>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
