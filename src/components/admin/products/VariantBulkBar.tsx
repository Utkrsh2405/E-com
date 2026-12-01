"use client";

import { useState } from "react";
import { Button, Input, Select } from "@/components/ui";
import { adjustMinor } from "@/lib/products/variants";
import { paiseToRupees, rupeesToPaise } from "@/lib/products/schema";
import type { VariantState } from "./types";

type Field = "price" | "compare" | "cost" | "stock" | "weight" | "barcode";

export type BulkApply = (fn: (v: VariantState) => Partial<VariantState>) => void;

/** Bulk edit toolbar; applies to selected variants (or all when none are selected). */
export function VariantBulkBar({ count, scope, apply, onGenerateSkus, busy }: {
  count: number;
  scope: "selected" | "all";
  apply: BulkApply;
  onGenerateSkus: (mode: "empty" | "all") => void;
  busy: boolean;
}) {
  const [field, setField] = useState<Field>("price");
  const [mode, setMode] = useState<"set" | "pct">("set");
  const [val, setVal] = useState("");
  const [err, setErr] = useState("");

  const money = field === "price" || field === "compare" || field === "cost";

  function run() {
    setErr("");
    const v = val.trim();
    if (mode === "pct") {
      const pct = Number(v);
      if (!money || !Number.isFinite(pct) || pct < -100 || pct > 1000) return setErr("Enter a percentage between -100 and 1000");
      apply((x) => {
        const cur = rupeesToPaise(x[field as "price"] || "");
        return cur === null ? {} : { [field]: paiseToRupees(adjustMinor(cur, pct)) };
      });
      return;
    }
    if (money) {
      if (v !== "" && rupeesToPaise(v) === null) return setErr("Invalid amount (e.g. 499.50)");
      if (field === "price" && v === "") return setErr("Enter a price");
      apply(() => ({ [field]: v === "" ? "" : paiseToRupees(rupeesToPaise(v)) }));
    } else if (field === "stock" || field === "weight") {
      if (!/^\d{1,9}$/.test(v) && !(v === "" && field === "weight")) return setErr("Enter a whole number");
      apply(() => ({ [field]: v }));
    } else apply(() => ({ [field]: v.slice(0, 64) }));
  }

  return (
    <div className="space-y-2 rounded-lg border border-border bg-surface-muted p-3">
      <div className="flex flex-wrap items-end gap-2">
        <span className="text-xs font-medium text-muted">Bulk edit {scope === "selected" ? `${count} selected` : "all variants"}</span>
        <Select aria-label="Field" value={field} onChange={(e) => { setField(e.target.value as Field); setErr(""); }} className="h-9 w-32">
          <option value="price">Price</option>
          <option value="compare">Compare-at</option>
          <option value="cost">Cost</option>
          <option value="stock">Stock</option>
          <option value="weight">Weight (g)</option>
          <option value="barcode">Barcode</option>
        </Select>
        <Select aria-label="Operation" value={mode} onChange={(e) => setMode(e.target.value as "set" | "pct")} className="h-9 w-36" disabled={!money}>
          <option value="set">Set to</option>
          <option value="pct">Adjust by %</option>
        </Select>
        <Input aria-label="Value" value={val} onChange={(e) => setVal(e.target.value)} placeholder={mode === "pct" ? "e.g. -10 or 15" : "Value"} className="h-9 w-32" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); run(); } }} />
        <Button type="button" size="sm" variant="secondary" onClick={run}>Apply</Button>
        <span className="mx-1 hidden h-6 w-px bg-border sm:block" />
        <Button type="button" size="sm" variant="secondary" loading={busy} onClick={() => onGenerateSkus("empty")}>Generate missing SKUs</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onGenerateSkus("all")}>Regenerate all</Button>
      </div>
      {err && <p role="alert" className="text-xs text-danger">{err}</p>}
    </div>
  );
}
