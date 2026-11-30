"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui";
import { COUNTRIES, getCountry } from "@/lib/markets/countries";

/** Searchable multi-select with conflict hints. `taken` maps ISO2 -> name of another ACTIVE market that already owns it. */
export function CountryPicker({
  value,
  onChange,
  taken,
  currency,
  error,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  taken: Record<string, string>;
  currency: string;
  error?: string;
}) {
  const [q, setQ] = useState("");
  const selected = useMemo(() => new Set(value), [value]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return COUNTRIES.filter((c) => !s || c.name.toLowerCase().includes(s) || c.iso2.toLowerCase() === s || c.currency.toLowerCase() === s);
  }, [q]);
  const conflicts = value.filter((c) => taken[c]);
  const sameCurrency = COUNTRIES.filter((c) => c.currency === currency && !selected.has(c.iso2) && !taken[c.iso2]);

  const toggle = (iso: string) => onChange(selected.has(iso) ? value.filter((v) => v !== iso) : [...value, iso]);

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5" aria-live="polite">
        {value.length === 0 && <span className="text-sm text-muted">No countries selected</span>}
        {value.map((iso) => {
          const c = getCountry(iso);
          const bad = Boolean(taken[iso]);
          return (
            <span key={iso} className={"inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs " + (bad ? "border-danger bg-danger-soft text-danger" : "border-border bg-surface-muted")}>
              {c?.flag} {c?.name ?? iso}
              <button type="button" aria-label={`Remove ${c?.name ?? iso}`} className="ml-0.5 rounded px-1 hover:bg-surface" onClick={() => toggle(iso)}>
                x
              </button>
            </span>
          );
        })}
      </div>
      {conflicts.length > 0 && (
        <p role="alert" className="mb-2 text-xs text-danger">
          Conflict: {conflicts.map((c) => `${getCountry(c)?.name} is in "${taken[c]}"`).join("; ")}. Remove them or deactivate the other market.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search country, code or currency" aria-label="Search countries" className="max-w-xs" />
        {sameCurrency.length > 0 && sameCurrency.length < 60 && (
          <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => onChange([...value, ...sameCurrency.map((c) => c.iso2)])}>
            Add all {currency} countries ({sameCurrency.length})
          </button>
        )}
        {value.length > 0 && (
          <button type="button" className="text-xs font-medium text-muted hover:underline" onClick={() => onChange([])}>
            Clear all
          </button>
        )}
      </div>
      <ul className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-border bg-surface text-sm" aria-label="Countries">
        {shown.map((c) => {
          const bad = taken[c.iso2];
          return (
            <li key={c.iso2}>
              <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 hover:bg-surface-muted">
                <input type="checkbox" className="h-4 w-4" checked={selected.has(c.iso2)} onChange={() => toggle(c.iso2)} />
                <span aria-hidden>{c.flag}</span>
                <span className="flex-1">{c.name}</span>
                {bad && <span className="text-xs text-warning">in {bad}</span>}
                <span className="text-xs text-muted">{c.currency}</span>
              </label>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-3 py-4 text-center text-muted">No matches</li>}
      </ul>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
