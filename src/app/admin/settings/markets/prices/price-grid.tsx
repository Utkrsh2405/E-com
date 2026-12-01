"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Input, Select, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { applyRounding, convertMinor, currencyDigits, formatMoney, minorToMajorString, parseMajor, resolveVariantPrice } from "@/lib/markets/pricing";
import { savePriceChanges } from "./actions";

export type GridMarket = { id: string; name: string; handle: string; currency: string; fxRate: number | null; priceAdjustmentBp: number; roundingMode: string };
export type GridRow = {
  id: string;
  sku: string;
  product: string;
  variant: string | null;
  pricePaise: number;
  comparePaise: number | null;
  explicit: Record<string, { price: string; compare: string }>;
};
type Cell = { price: string; compare: string };
const EMPTY: Cell = { price: "", compare: "" };
const k = (variantId: string, marketId: string) => `${variantId}:${marketId}`;

export function PriceGrid({ markets, rows, baseCurrency }: { markets: GridMarket[]; rows: GridRow[]; baseCurrency: string }) {
  const router = useRouter();
  const initial = useMemo(() => {
    const m = new Map<string, Cell>();
    for (const r of rows) for (const [mid, c] of Object.entries(r.explicit)) m.set(k(r.id, mid), c);
    return m;
  }, [rows]);
  const [baseline, setBaseline] = useState(initial);
  const [values, setValues] = useState<Map<string, Cell>>(() => new Map(initial));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkMarket, setBulkMarket] = useState("all");
  const [pct, setPct] = useState("5");
  const [copyFrom, setCopyFrom] = useState(markets[0]?.id ?? "");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [cellErrors, setCellErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const tableRef = useRef<HTMLDivElement>(null);

  const get = (key: string): Cell => values.get(key) ?? EMPTY;
  const base = (key: string): Cell => baseline.get(key) ?? EMPTY;
  const isDirty = (key: string) => get(key).price !== base(key).price || get(key).compare !== base(key).compare;
  const dirtyKeys = useMemo(() => {
    const keys = new Set([...values.keys(), ...baseline.keys()]);
    return [...keys].filter((key) => {
      const a = values.get(key) ?? EMPTY;
      const b = baseline.get(key) ?? EMPTY;
      return a.price !== b.price || a.compare !== b.compare;
    });
  }, [values, baseline]);

  useEffect(() => {
    if (!dirtyKeys.length) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirtyKeys.length]);

  const setCell = (key: string, patch: Partial<Cell>) => setValues((p) => new Map(p).set(key, { ...(p.get(key) ?? EMPTY), ...patch }));

  const auto = (r: GridRow, m: GridMarket) => resolveVariantPrice({ pricePaise: r.pricePaise, comparePaise: r.comparePaise }, { ...m, isPrimary: false }, null, baseCurrency);
  /** Current effective price (explicit if valid, else automatic) in minor units of the market currency. */
  const effective = (r: GridRow, m: GridMarket): number => {
    const e = parseMajor(get(k(r.id, m.id)).price, m.currency);
    return e && e > 0 ? e : auto(r, m).pricePaise;
  };

  const targets = (bulkMarket === "all" ? markets : markets.filter((m) => m.id === bulkMarket));
  const selRows = rows.filter((r) => selected.has(r.id));

  const bulk = (fn: (r: GridRow, m: GridMarket) => Cell | null) => {
    if (!selRows.length) return setMsg({ error: "Select at least one row first." });
    setMsg(null);
    setValues((prev) => {
      const next = new Map(prev);
      for (const r of selRows) for (const m of targets) {
        const c = fn(r, m);
        if (c) next.set(k(r.id, m.id), c);
      }
      return next;
    });
  };

  const adjustPercent = () => {
    const p = Number(pct);
    if (!Number.isFinite(p) || p <= -100 || p > 1000) return setMsg({ error: "Enter a percentage between -99 and 1000." });
    bulk((r, m) => {
      const d = currencyDigits(m.currency);
      const price = applyRounding(Math.round(effective(r, m) * (1 + p / 100)), m.roundingMode, d);
      const curCmp = parseMajor(get(k(r.id, m.id)).compare, m.currency);
      const cmp = curCmp ? applyRounding(Math.round(curCmp * (1 + p / 100)), m.roundingMode, d) : null;
      return { price: minorToMajorString(price, m.currency), compare: cmp && cmp > price ? minorToMajorString(cmp, m.currency) : "" };
    });
  };

  const copyMarket = () => {
    const src = markets.find((m) => m.id === copyFrom);
    if (!src) return;
    bulk((r, m) => {
      if (m.id === src.id) return null;
      const srcMinor = effective(r, src);
      if (m.currency === src.currency) return { price: minorToMajorString(srcMinor, m.currency), compare: get(k(r.id, src.id)).compare };
      if (!m.fxRate || !src.fxRate) return null;
      const converted = convertMinor(srcMinor, { baseDigits: currencyDigits(src.currency), targetDigits: currencyDigits(m.currency), fx: m.fxRate / src.fxRate, bp: 0 });
      return { price: minorToMajorString(applyRounding(converted, m.roundingMode, currencyDigits(m.currency)), m.currency), compare: "" };
    });
  };

  const save = () =>
    start(async () => {
      setMsg(null);
      setCellErrors({});
      const changes = dirtyKeys.map((key) => {
        const [variantId, marketId] = key.split(":");
        const c = get(key);
        return { variantId, marketId, price: c.price.trim(), compare: c.price.trim() ? c.compare.trim() : "" };
      });
      const r = await savePriceChanges(changes);
      if (r.error) {
        setMsg({ error: r.error });
        setCellErrors(r.cellErrors ?? {});
        return;
      }
      setBaseline(new Map(values));
      setMsg({ ok: r.ok });
      router.refresh();
    });

  const focusNext = (e: React.KeyboardEvent<HTMLInputElement>, ri: number, ci: string) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const next = tableRef.current?.querySelector<HTMLInputElement>(`[data-cell="${ri + (e.shiftKey ? -1 : 1)}-${ci}"]`);
    next?.focus();
    next?.select();
  };

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  return (
    <div>
      <div className="mb-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-muted">
            Apply to
            <Select value={bulkMarket} onChange={(e) => setBulkMarket(e.target.value)} className="mt-1 h-9 w-44" aria-label="Bulk target market">
              <option value="all">All shown markets</option>
              {markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.currency})
                </option>
              ))}
            </Select>
          </label>
          <label className="text-xs text-muted">
            Change by %
            <span className="mt-1 flex gap-1">
              <Input value={pct} onChange={(e) => setPct(e.target.value)} inputMode="decimal" className="h-9 w-20" aria-label="Percent change" />
              <Button size="sm" variant="secondary" onClick={adjustPercent}>
                Apply +/- %
              </Button>
            </span>
          </label>
          {markets.length > 1 && (
            <label className="text-xs text-muted">
              Copy from market
              <span className="mt-1 flex gap-1">
                <Select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} className="h-9 w-40" aria-label="Copy source market">
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
                <Button size="sm" variant="secondary" onClick={copyMarket}>
                  Copy
                </Button>
              </span>
            </label>
          )}
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => bulk((r, m) => ({ price: minorToMajorString(auto(r, m).pricePaise, m.currency), compare: auto(r, m).comparePaise ? minorToMajorString(auto(r, m).comparePaise!, m.currency) : "" }))}>
              Freeze automatic
            </Button>
            <Button size="sm" variant="ghost" onClick={() => bulk(() => ({ price: "", compare: "" }))}>
              Clear explicit
            </Button>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-xs text-muted" aria-live="polite">
              {selRows.length} selected, {dirtyKeys.length} unsaved
            </span>
            <Button variant="primary" onClick={save} loading={pending} disabled={!dirtyKeys.length}>
              Save changes
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">
          Grey placeholders show the automatic price (base x FX x adjustment, rounded). Typing a price makes it explicit; clearing it returns to automatic. Enter moves down a row.
        </p>
      </div>
      {msg?.error && <Alert tone="danger">{msg.error}</Alert>}
      {msg?.ok && <Alert tone="success">{msg.ok}</Alert>}

      <div ref={tableRef}>
      <TableWrap className="mt-3 max-h-[70vh]">
        <Table>
          <THead>
            <Tr>
              <Th className="w-8">
                <input type="checkbox" aria-label="Select all rows" checked={allSelected} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} />
              </Th>
              <Th>SKU / product</Th>
              <Th className="text-right">Base ({baseCurrency})</Th>
              {markets.map((m) => (
                <Th key={m.id} className="min-w-[13rem]">
                  {m.name} ({m.currency}) price / compare
                </Th>
              ))}
            </Tr>
          </THead>
          <TBody>
            {rows.map((r, ri) => (
              <Tr key={r.id}>
                <Td>
                  <input
                    type="checkbox"
                    aria-label={`Select ${r.sku}`}
                    checked={selected.has(r.id)}
                    onChange={(e) =>
                      setSelected((p) => {
                        const n = new Set(p);
                        if (e.target.checked) n.add(r.id);
                        else n.delete(r.id);
                        return n;
                      })
                    }
                  />
                </Td>
                <Td>
                  <div className="font-medium">{r.sku}</div>
                  <div className="max-w-[14rem] truncate text-xs text-muted" title={`${r.product}${r.variant ? ` - ${r.variant}` : ""}`}>
                    {r.product}
                    {r.variant ? ` - ${r.variant}` : ""}
                  </div>
                </Td>
                <Td className="text-right tabular-nums">{formatMoney(r.pricePaise, baseCurrency)}</Td>
                {markets.map((m) => {
                  const key = k(r.id, m.id);
                  const c = get(key);
                  const a = auto(r, m);
                  const err = cellErrors[key];
                  return (
                    <Td key={m.id} className={isDirty(key) ? "bg-accent-soft/40" : undefined}>
                      <div className="flex gap-1">
                        <Input
                          data-cell={`${ri}-${m.id}-p`}
                          value={c.price}
                          inputMode="decimal"
                          placeholder={minorToMajorString(a.pricePaise, a.currency)}
                          aria-label={`${r.sku} ${m.name} price`}
                          aria-invalid={Boolean(err)}
                          onChange={(e) => setCell(key, { price: e.target.value })}
                          onKeyDown={(e) => focusNext(e, ri, `${m.id}-p`)}
                          className="h-8 w-24 text-right tabular-nums"
                        />
                        <Input
                          data-cell={`${ri}-${m.id}-c`}
                          value={c.compare}
                          inputMode="decimal"
                          placeholder={a.comparePaise ? minorToMajorString(a.comparePaise, a.currency) : "compare"}
                          aria-label={`${r.sku} ${m.name} compare price`}
                          onChange={(e) => setCell(key, { compare: e.target.value })}
                          onKeyDown={(e) => focusNext(e, ri, `${m.id}-c`)}
                          className="h-8 w-24 text-right tabular-nums"
                        />
                      </div>
                      {err && <p className="mt-0.5 text-[11px] text-danger">{err}</p>}
                    </Td>
                  );
                })}
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableWrap>
      </div>
    </div>
  );
}
