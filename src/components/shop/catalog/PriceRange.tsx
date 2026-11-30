"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Dual-handle price slider (major units) with number inputs; commits (debounced) via onCommit.
 * The parent keys this component by the committed range so it re-initialises when the URL changes.
 */
export function PriceRange({
  bounds,
  min,
  max,
  currency,
  digits,
  onCommit,
}: {
  bounds: { min: number; max: number };
  min: number | null;
  max: number | null;
  currency: string;
  digits: number;
  onCommit: (min: number | null, max: number | null) => void;
}) {
  const lo = bounds.min;
  const hi = bounds.max;
  const startA = Math.min(hi, Math.max(lo, min ?? lo));
  const startB = Math.min(hi, Math.max(lo, max ?? hi));
  const [a, setA] = useState(startA);
  const [b, setB] = useState(startB);
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  });

  useEffect(() => {
    if (a === startA && b === startB) return;
    const t = setTimeout(() => commit.current(a <= lo ? null : a, b >= hi ? null : b), 500);
    return () => clearTimeout(t);
  }, [a, b, startA, startB, lo, hi]);

  const clamp = (n: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
  const step = digits > 0 && hi - lo < 50 ? 0.5 : 1;
  const sym = (() => {
    try {
      return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
    } catch {
      return currency;
    }
  })();
  const pct = (n: number) => ((n - lo) / Math.max(1, hi - lo)) * 100;
  const thumb =
    "pointer-events-none absolute inset-0 h-6 w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-accent [&::-moz-range-thumb]:bg-surface [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-accent [&::-webkit-slider-thumb]:bg-surface";

  return (
    <div>
      <div className="relative h-6">
        <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded bg-border" />
        <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded bg-accent" style={{ left: `${pct(a)}%`, right: `${100 - pct(b)}%` }} />
        <input type="range" min={lo} max={hi} step={step} value={a} aria-label="Minimum price slider" onChange={(e) => setA(Math.min(clamp(Number(e.target.value)), b))} className={thumb} />
        <input type="range" min={lo} max={hi} step={step} value={b} aria-label="Maximum price slider" onChange={(e) => setB(Math.max(clamp(Number(e.target.value)), a))} className={thumb} />
      </div>
      <div className="mt-3 flex items-center gap-2 text-sm">
        <label className="flex flex-1 items-center gap-1 rounded-md border border-border-strong px-2">
          <span className="text-muted">{sym}</span>
          <input type="number" inputMode="decimal" aria-label="Minimum price" value={a} min={lo} max={hi} onChange={(e) => setA(Math.min(clamp(Number(e.target.value)), b))} className="h-8 w-full bg-transparent outline-none" />
        </label>
        <span aria-hidden className="text-muted">to</span>
        <label className="flex flex-1 items-center gap-1 rounded-md border border-border-strong px-2">
          <span className="text-muted">{sym}</span>
          <input type="number" inputMode="decimal" aria-label="Maximum price" value={b} min={lo} max={hi} onChange={(e) => setB(Math.max(clamp(Number(e.target.value)), a))} className="h-8 w-full bg-transparent outline-none" />
        </label>
      </div>
    </div>
  );
}
