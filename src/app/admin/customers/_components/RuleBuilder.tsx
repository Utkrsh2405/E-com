"use client";

import { useEffect, useMemo, useState } from "react";
import { previewSegmentCount } from "@/lib/customers/actions";
import { Button, Input, Select } from "@/components/ui";

type FieldKind = "tag" | "money" | "int" | "days" | "bool" | "country" | "text";
type Def = { label: string; kind: FieldKind; ops: { v: string; label: string }[] };

const NUM_OPS = [{ v: "gte", label: "at least" }, { v: "lte", label: "at most" }, { v: "gt", label: "more than" }, { v: "lt", label: "less than" }, { v: "eq", label: "exactly" }];
const DEFS: Record<string, Def> = {
  tags: { label: "Tag", kind: "tag", ops: [{ v: "has", label: "has tag" }, { v: "not_has", label: "does not have tag" }] },
  spent: { label: "Total spent", kind: "money", ops: NUM_OPS },
  orders: { label: "Number of orders", kind: "int", ops: NUM_OPS },
  aov: { label: "Average order value", kind: "money", ops: NUM_OPS.slice(0, 4) },
  last_order_days: { label: "Last order", kind: "days", ops: [{ v: "within", label: "within last N days" }, { v: "older", label: "more than N days ago" }, { v: "never", label: "never ordered" }] },
  created_days: { label: "Customer since", kind: "days", ops: [{ v: "within", label: "within last N days" }, { v: "older", label: "more than N days ago" }] },
  marketing: { label: "Marketing consent", kind: "bool", ops: [{ v: "is", label: "is" }] },
  country: { label: "Country (ISO2)", kind: "country", ops: [{ v: "eq", label: "is" }] },
  state: { label: "State / region", kind: "text", ops: [{ v: "eq", label: "is" }] },
  email_domain: { label: "Email domain", kind: "text", ops: [{ v: "eq", label: "is" }] },
};

type Row = { key: number; field: string; op: string; value: string };

/** Converts UI rows to API rules (money typed in major units -> minor). Pure; used for preview and submit. */
function toRules(rows: Row[], digits: number) {
  const out: { field: string; op: string; value: string | number | boolean }[] = [];
  for (const r of rows) {
    const def = DEFS[r.field];
    if (!def) continue;
    if (def.kind === "bool") out.push({ field: r.field, op: r.op, value: r.value !== "no" });
    else if (r.op === "never") out.push({ field: r.field, op: r.op, value: 0 });
    else if (def.kind === "money") {
      const n = Number(r.value);
      if (r.value.trim() !== "" && Number.isFinite(n) && n >= 0) out.push({ field: r.field, op: r.op, value: Math.round(n * 10 ** digits) });
    } else if (def.kind === "int" || def.kind === "days") {
      const n = Number(r.value);
      if (r.value.trim() !== "" && Number.isInteger(n) && n >= 0) out.push({ field: r.field, op: r.op, value: n });
    } else if (r.value.trim()) out.push({ field: r.field, op: r.op, value: r.value.trim() });
  }
  return out;
}

export function RuleBuilder({ digits, currency }: { digits: number; currency: string }) {
  const [rows, setRows] = useState<Row[]>([{ key: 1, field: "spent", op: "gte", value: "" }]);
  const [count, setCount] = useState<number | null>(null);
  const rules = useMemo(() => toRules(rows, digits), [rows, digits]);
  const json = JSON.stringify(rules);

  useEffect(() => {
    if (rules.length === 0) return;
    let live = true;
    const t = setTimeout(() => {
      previewSegmentCount(JSON.parse(json)).then((n) => live && setCount(n)).catch(() => live && setCount(null));
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [json, rules.length]);

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-3">
      <input type="hidden" name="rules" value={json} />
      {rows.map((r) => {
        const def = DEFS[r.field];
        return (
          <div key={r.key} className="grid gap-2 rounded-lg border border-border p-3">
            <Select aria-label="Field" value={r.field} onChange={(e) => update(r.key, { field: e.target.value, op: DEFS[e.target.value].ops[0].v, value: "" })}>
              {Object.entries(DEFS).map(([k, d]) => <option key={k} value={k}>{d.label}</option>)}
            </Select>
            <Select aria-label="Condition" value={r.op} onChange={(e) => update(r.key, { op: e.target.value })}>
              {def.ops.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
            </Select>
            {def.kind === "bool" ? (
              <Select aria-label="Value" value={r.value || "yes"} onChange={(e) => update(r.key, { value: e.target.value })}>
                <option value="yes">Subscribed</option><option value="no">Not subscribed</option>
              </Select>
            ) : r.op === "never" ? (
              <span className="self-center text-sm text-muted">No value needed</span>
            ) : (
              <Input
                aria-label="Value"
                value={r.value}
                inputMode={def.kind === "money" || def.kind === "int" || def.kind === "days" ? "decimal" : "text"}
                placeholder={def.kind === "money" ? `Amount in ${currency}` : def.kind === "days" ? "Days" : def.kind === "country" ? "IN" : "Value"}
                onChange={(e) => update(r.key, { value: e.target.value })}
              />
            )}
            <Button type="button" variant="ghost" aria-label="Remove rule" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>Remove</Button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" size="sm" disabled={rows.length >= 12} onClick={() => setRows((rs) => [...rs, { key: Math.max(0, ...rs.map((x) => x.key)) + 1, field: "tags", op: "has", value: "" }])}>
          Add rule
        </Button>
        <span aria-live="polite" className="text-sm text-muted">
          {rules.length === 0 ? "Fill in a rule to see the live count." : count === null ? "Counting..." : count < 0 ? "Too many previews; slow down." : `${count} matching ${count === 1 ? "customer" : "customers"} right now`}
        </span>
      </div>
    </div>
  );
}
