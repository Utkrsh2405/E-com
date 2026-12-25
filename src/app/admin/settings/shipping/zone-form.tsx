"use client";

import { useActionState, useMemo, useState } from "react";
import { Alert, Button, Field, Input, Switch, cn } from "@/components/ui";
import { COUNTRIES, INDIAN_STATES } from "@/lib/markets/countries";
import { saveZone } from "./actions";

type Initial = { id?: string; name: string; countries: string[]; states: string[]; isActive: boolean };

const chip = (on: boolean) =>
  cn(
    "rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring",
    on ? "border-accent bg-accent text-accent-foreground" : "border-border-strong bg-surface text-text hover:bg-surface-muted",
  );

export default function ZoneForm({ initial }: { initial?: Initial }) {
  const [state, action, pending] = useActionState(saveZone, undefined);
  const [name, setName] = useState(initial?.name ?? "");
  const [countries, setCountries] = useState<string[]>(initial?.countries ?? []);
  const [states, setStates] = useState<string[]>(initial?.states ?? []);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(initial?.isActive ?? true);
  const fe = state?.fieldErrors ?? {};
  const row = countries.includes("*");
  const indiaOnly = countries.length === 1 && countries[0] === "IN";

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return COUNTRIES.filter((c) => !t || c.name.toLowerCase().includes(t) || c.iso2.toLowerCase() === t).slice(0, 60);
  }, [q]);

  const toggleCountry = (iso: string) => {
    setCountries((cs) => (cs.includes(iso) ? cs.filter((c) => c !== iso) : [...cs.filter((c) => c !== "*"), iso]));
    setStates([]);
  };
  const toggleState = (s: string) => setStates((xs) => (xs.includes(s) ? xs.filter((v) => v !== s) : [...xs, s]));
  const nameOf = (iso: string) => (iso === "*" ? "Rest of world" : COUNTRIES.find((c) => c.iso2 === iso)?.name ?? iso);

  return (
    <form action={action} className="space-y-4">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="countries" value={JSON.stringify(countries)} />
      <input type="hidden" name="states" value={JSON.stringify(indiaOnly ? states : [])} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Zone name" htmlFor={`zn-${initial?.id ?? "new"}`} error={fe.name} required>
          <Input id={`zn-${initial?.id ?? "new"}`} name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. India metros" />
        </Field>
        <Switch name="isActive" checked={active} onChange={(e) => setActive(e.target.checked)} label="Active" />
      </div>

      <div>
        <p className="mb-1.5 text-[13px] font-medium text-text">Countries</p>
        <div className="mb-2 flex flex-wrap gap-1.5" aria-live="polite">
          {countries.length === 0 && <span className="text-xs text-muted">None selected</span>}
          {countries.map((c) => (
            <button type="button" key={c} className={chip(true)} onClick={() => toggleCountry(c)} aria-label={`Remove ${nameOf(c)}`}>
              {nameOf(c)} x
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label="Search countries" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search countries..." className="max-w-xs" />
          <button type="button" className={chip(row)} onClick={() => { setCountries(row ? [] : ["*"]); setStates([]); }}>
            Rest of world
          </button>
          <button type="button" className={chip(false)} onClick={() => { setCountries(["IN"]); setStates([]); }}>
            India only
          </button>
        </div>
        {!row && (
          <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-surface-muted/40 p-2">
            {filtered.map((c) => (
              <button type="button" key={c.iso2} className={chip(countries.includes(c.iso2))} aria-pressed={countries.includes(c.iso2)} onClick={() => toggleCountry(c.iso2)}>
                {c.name}
              </button>
            ))}
            {filtered.length === 0 && <span className="p-1 text-xs text-muted">No matches</span>}
          </div>
        )}
        {fe.countries && <p role="alert" className="mt-1 text-xs text-danger">{fe.countries}</p>}
      </div>

      {indiaOnly && (
        <div>
          <p className="mb-1 text-[13px] font-medium text-text">States (optional)</p>
          <p className="mb-2 text-xs text-muted">Leave empty for all of India. Pick states to make this a state-level zone, which wins over the country zone.</p>
          <div className="flex flex-wrap gap-1.5">
            {INDIAN_STATES.map((s) => (
              <button type="button" key={s.code} className={chip(states.includes(s.name))} aria-pressed={states.includes(s.name)} onClick={() => toggleState(s.name)}>
                {s.name}
              </button>
            ))}
          </div>
          {fe.states && <p role="alert" className="mt-1 text-xs text-danger">{fe.states}</p>}
        </div>
      )}

      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.ok && <Alert tone="success">{state.ok}</Alert>}
      <Button type="submit" variant="primary" loading={pending}>
        {initial?.id ? "Save zone" : "Create zone"}
      </Button>
    </form>
  );
}
