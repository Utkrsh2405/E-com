"use client";

import { useState, useTransition } from "react";
import { Badge, Button, cn } from "@/components/ui";
import { rowAction, rowActionDanger } from "@/components/ui/content";
import { formatMinor } from "@/lib/shipping/money";
import { etaText } from "@/lib/shipping/match";
import { deleteRate, reorderRates, toggleRate } from "./actions";
import RateForm, { type RateView } from "./rate-form";

function summary(r: RateView): string {
  const cur = r.currency || "INR";
  const bits: string[] = [];
  if (r.type === "FREE") bits.push(r.freeOverPaise != null ? `Free over ${formatMinor(r.freeOverPaise, cur)}` : "Free");
  else {
    bits.push(r.pricePaise === 0 ? "Free" : formatMinor(r.pricePaise, cur));
    if (r.freeOverPaise != null) bits.push(`free over ${formatMinor(r.freeOverPaise, cur)}`);
  }
  if (r.minWeightGrams != null || r.maxWeightGrams != null) bits.push(`${r.minWeightGrams ?? 0}-${r.maxWeightGrams ?? "any"} g`);
  if (r.minSubtotalPaise != null || r.maxSubtotalPaise != null)
    bits.push(`${r.minSubtotalPaise != null ? formatMinor(r.minSubtotalPaise, cur) : "0"} - ${r.maxSubtotalPaise != null ? formatMinor(r.maxSubtotalPaise, cur) : "any"}`);
  const eta = etaText(r.etaMinDays, r.etaMaxDays);
  if (eta) bits.push(eta);
  bits.push(r.codAvailable ? (r.codFeePaise ? `COD +${formatMinor(r.codFeePaise, cur)}` : "COD") : "No COD");
  return bits.join(" · ");
}

const TYPE_LABEL: Record<RateView["type"], string> = { FLAT: "Flat", WEIGHT_BASED: "Weight", PRICE_BASED: "Price", FREE: "Free", PICKUP: "Pickup" };

export default function RateList({ zoneId, rates }: { zoneId: string; rates: RateView[] }) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const byId = new Map(rates.map((r) => [r.id, r]));
  const ids = (order ?? rates.map((r) => r.id)).filter((i) => byId.has(i));
  for (const r of rates) if (!ids.includes(r.id)) ids.push(r.id);

  const commit = (next: string[]) => {
    setOrder(next);
    start(async () => {
      await reorderRates(zoneId, next);
    });
  };
  const move = (id: string, dir: -1 | 1) => {
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };
  const drop = (target: string) => {
    if (!dragId || dragId === target) return;
    const next = ids.filter((i) => i !== dragId);
    next.splice(next.indexOf(target), 0, dragId);
    setDragId(null);
    commit(next);
  };

  if (ids.length === 0) return <p className="px-4 py-6 text-sm text-muted">No rates yet. Add one below or apply a preset.</p>;

  return (
    <ul className={cn("divide-y divide-border", pending && "opacity-70")} aria-label="Shipping rates">
      {ids.map((id, idx) => {
        const r = byId.get(id)!;
        return (
          <li
            key={id}
            draggable
            onDragStart={() => setDragId(id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drop(id)}
            onDragEnd={() => setDragId(null)}
            className={cn("px-4 py-3", dragId === id && "opacity-50")}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="cursor-grab select-none text-muted" aria-hidden="true" title="Drag to reorder">⋮⋮</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-text">{r.name}</span>
                  <Badge>{TYPE_LABEL[r.type]}</Badge>
                  {!r.isActive && <Badge tone="warning">Inactive</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-muted">{summary(r)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" className={rowAction} onClick={() => move(id, -1)} disabled={idx === 0} aria-label={`Move ${r.name} up`}>Up</button>
                <button type="button" className={rowAction} onClick={() => move(id, 1)} disabled={idx === ids.length - 1} aria-label={`Move ${r.name} down`}>Down</button>
                <form action={toggleRate}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="active" value={r.isActive ? "0" : "1"} />
                  <button type="submit" className={rowAction}>{r.isActive ? "Disable" : "Enable"}</button>
                </form>
                <button type="button" className={rowAction} onClick={() => setEditing(editing === id ? null : id)} aria-expanded={editing === id}>Edit</button>
                <form action={deleteRate} onSubmit={(e) => { if (!confirm(`Delete rate "${r.name}"?`)) e.preventDefault(); }}>
                  <input type="hidden" name="id" value={id} />
                  <button type="submit" className={rowActionDanger}>Delete</button>
                </form>
              </div>
            </div>
            {editing === id && (
              <div className="mt-4 rounded-lg border border-border bg-surface-muted/40 p-4">
                <RateForm zoneId={zoneId} initial={r} />
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => setEditing(null)}>Close</Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
