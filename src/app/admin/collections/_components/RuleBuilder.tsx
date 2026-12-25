"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { previewSmartCollection } from "@/lib/collections/picker-actions";
import {
  FIELDS, FIELD_META, MAX_CONDITIONS, OP_LABEL, ruleSetSchema, type Condition, type RuleField,
} from "@/lib/collections/rules";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Input, Select, Switch } from "@/components/ui";
import { iconBtn, type RuleDraft } from "./types";

type Preview = { count: number; sample: { id: string; title: string; status: string; vendor: string | null }[] } | { error: string } | null;

const rupees = (minor: unknown) => (typeof minor === "number" ? String(minor / 100) : minor ? String(Number(minor) / 100) : "");

function ValueInput({ c, onChange, id }: { c: Condition; onChange: (v: string | number | undefined) => void; id: string }) {
  const kind = FIELD_META[c.field].kind;
  if (c.op === "is_set" || c.op === "is_not_set") return <span className="text-sm text-muted">no value needed</span>;
  if (kind === "money") {
    return (
      <Input
        key={`${id}-${c.field}`}
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        aria-label="Amount"
        defaultValue={rupees(c.value)}
        onChange={(e) => {
          const n = parseFloat(e.target.value);
          onChange(Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined);
        }}
      />
    );
  }
  if (kind === "int") {
    return (
      <Input
        key={`${id}-${c.field}`}
        type="number" min={0} step={1} inputMode="numeric" aria-label="Number"
        defaultValue={c.value === undefined ? "" : String(c.value)}
        onChange={(e) => {
          const n = parseInt(e.target.value, 10);
          onChange(Number.isFinite(n) && n >= 0 ? n : undefined);
        }}
      />
    );
  }
  if (kind === "date") {
    return (
      <Input
        key={`${id}-${c.field}`}
        type="date" aria-label="Date"
        defaultValue={typeof c.value === "string" ? c.value.slice(0, 10) : ""}
        onChange={(e) => onChange(e.target.value || undefined)}
      />
    );
  }
  return (
    <Input
      key={`${id}-${c.field}`}
      aria-label="Value" maxLength={200}
      defaultValue={typeof c.value === "string" ? c.value : ""}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function RuleBuilder({ value, onChange, error }: { value: RuleDraft; onChange: (v: RuleDraft) => void; error?: string }) {
  const [preview, setPreview] = useState<Preview>(null);
  const [loading, setLoading] = useState(false);
  const [activeOnly, setActiveOnly] = useState(true);
  const seq = useRef(0);
  // stable row keys so inputs keep focus/state when rows are added/removed
  const nextKey = useRef(value.conditions.length);
  const [keys, setKeys] = useState<number[]>(() => value.conditions.map((_, i) => i));
  const newKey = () => nextKey.current++;

  const validation = useMemo(() => ruleSetSchema.safeParse(value), [value]);
  const issue = validation.success ? null : validation.error.issues[0]?.message ?? "Invalid rules";
  const json = useMemo(() => JSON.stringify(value), [value]);

  useEffect(() => {
    if (!validation.success) return;
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await previewSmartCollection(json, activeOnly);
        if (my === seq.current) setPreview(r);
      } catch {
        if (my === seq.current) setPreview({ error: "Preview unavailable" });
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [json, activeOnly, validation.success]);

  const set = (i: number, patch: Partial<Condition>) =>
    onChange({ ...value, conditions: value.conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const setField = (i: number, field: RuleField) => {
    const op = FIELD_META[field].ops.includes(value.conditions[i].op) ? value.conditions[i].op : FIELD_META[field].ops[0];
    set(i, { field, op, value: undefined });
    setKeys((k) => k.map((x, j) => (j === i ? newKey() : x)));
  };

  return (
    <Card>
      <CardHeader title="Conditions" description="Products matching these rules are added and removed automatically." />
      <CardBody className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <legend className="sr-only">Match mode</legend>
          <span className="text-muted">Products must match</span>
          {(["all", "any"] as const).map((m) => (
            <label key={m} className="inline-flex cursor-pointer items-center gap-1.5">
              <input type="radio" name="rule-match" checked={value.match === m} onChange={() => onChange({ ...value, match: m })} className="accent-[var(--color-accent,currentColor)]" />
              {m === "all" ? "all conditions" : "any condition"}
            </label>
          ))}
        </fieldset>

        <ul className="space-y-2">
          {value.conditions.map((c, i) => {
            const meta = FIELD_META[c.field];
            return (
              <li key={keys[i] ?? i} className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface-muted/40 p-2 sm:grid-cols-[1fr_1fr_1.2fr_auto]">
                <Select aria-label="Field" value={c.field} onChange={(e) => setField(i, e.target.value as RuleField)}>
                  {FIELDS.map((f) => <option key={f} value={f}>{FIELD_META[f].label}</option>)}
                </Select>
                <Select aria-label="Operator" value={c.op} onChange={(e) => set(i, { op: e.target.value as Condition["op"] })}>
                  {meta.ops.map((o) => <option key={o} value={o}>{OP_LABEL[o]}</option>)}
                </Select>
                <ValueInput id={String(keys[i] ?? i)} c={c} onChange={(v) => set(i, { value: v })} />
                <button type="button" className={`${iconBtn} justify-self-end hover:text-danger`} aria-label={`Remove condition ${i + 1}`} disabled={value.conditions.length === 1}
                  onClick={() => { setKeys((k) => k.filter((_, j) => j !== i)); onChange({ ...value, conditions: value.conditions.filter((_, j) => j !== i) }); }}>
                  ✕
                </button>
                {meta.hint && <p className="text-xs text-muted sm:col-span-4">{meta.hint}{meta.kind === "money" ? " Amounts are in store currency (major units)." : ""}</p>}
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" size="sm" disabled={value.conditions.length >= MAX_CONDITIONS}
            onClick={() => { setKeys((k) => [...k, newKey()]); onChange({ ...value, conditions: [...value.conditions, { field: "tag", op: "eq", value: "" }] }); }}>
            + Add condition
          </Button>
          <span className="text-xs text-muted">{value.conditions.length}/{MAX_CONDITIONS}</span>
        </div>

        <div className="rounded-lg border border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
            <div className="text-sm font-medium" aria-live="polite">
              {issue ? <span className="text-danger">{issue}</span> : loading && !preview ? "Calculating…" : preview && "count" in preview ? (
                <>{preview.count} product{preview.count === 1 ? "" : "s"} match{loading && <span className="ml-2 text-xs font-normal text-muted">updating…</span>}</>
              ) : preview && "error" in preview ? <span className="text-danger">{preview.error}</span> : "Preview"}
            </div>
            <Switch checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} label={<span className="text-xs">Active products only</span>} />
          </div>
          {preview && "sample" in preview && !issue && (
            preview.sample.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted">No products match yet. Check the conditions above.</p>
            ) : (
              <ol className="max-h-72 divide-y divide-border overflow-auto text-sm">
                {preview.sample.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 px-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate">{p.title}</span>
                    {p.vendor && <span className="hidden text-xs text-muted sm:inline">{p.vendor}</span>}
                    {p.status !== "ACTIVE" && <Badge tone="warning">{p.status}</Badge>}
                  </li>
                ))}
                {preview.count > preview.sample.length && <li className="px-3 py-1.5 text-xs text-muted">…and {preview.count - preview.sample.length} more</li>}
              </ol>
            )
          )}
        </div>
      </CardBody>
    </Card>
  );
}
