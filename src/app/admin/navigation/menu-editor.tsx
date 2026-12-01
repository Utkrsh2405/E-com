"use client";

import { useActionState, useState } from "react";
import { Button, Input } from "@/components/ui";
import { FormMsg } from "@/components/ui/content";
import { saveMenu } from "@/lib/navigation/actions";
import { MAX_ITEMS, type NavItem } from "@/lib/navigation/schema";

type Row = { label: string; href: string; depth: 0 | 1 };

// Flat list with depth (0 = top level, 1 = child of the nearest previous top-level row).
function flatten(items: NavItem[]): Row[] {
  return items.flatMap((i) => [
    { label: i.label, href: i.href, depth: 0 as const },
    ...(i.children ?? []).map((c) => ({ label: c.label, href: c.href, depth: 1 as const })),
  ]);
}

function nest(rows: Row[]): NavItem[] {
  const out: NavItem[] = [];
  for (const r of rows) {
    if (r.depth === 1 && out.length) {
      const parent = out[out.length - 1];
      (parent.children ??= []).push({ label: r.label, href: r.href });
    } else out.push({ label: r.label, href: r.href });
  }
  return out;
}

const mini = "inline-flex h-8 items-center rounded-md px-2 text-[13px] font-medium text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40";

export default function MenuEditor({ handle, initial }: { handle: string; initial: NavItem[] }) {
  const [state, action, pending] = useActionState(saveMenu, undefined);
  const [rows, setRows] = useState<Row[]>(() => flatten(initial));

  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const c = [...rs];
      [c[i], c[j]] = [c[j], c[i]];
      // First row can never be a child
      if (c[0]) c[0] = { ...c[0], depth: 0 };
      return c;
    });
  const remove = (i: number) =>
    setRows((rs) => {
      const c = rs.filter((_, j) => j !== i);
      if (c[0]) c[0] = { ...c[0], depth: 0 };
      return c;
    });

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="handle" value={handle} />
      <input type="hidden" name="items" value={JSON.stringify(nest(rows))} />
      <FormMsg error={state?.error} ok={state?.ok ? "Saved. Live immediately." : undefined} />
      {rows.map((r, i) => (
        <div
          key={i}
          className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-muted/50 p-2"
          style={{ marginLeft: r.depth * 24 }}
        >
          <Input aria-label="Label" placeholder="Label" value={r.label} onChange={(e) => set(i, { label: e.target.value })} className="w-full sm:w-44 sm:flex-none" />
          <Input aria-label="Link" placeholder="/path or https://..." value={r.href} onChange={(e) => set(i, { href: e.target.value })} className="w-full sm:min-w-0 sm:flex-1" />
          <div className="flex flex-wrap items-center gap-0.5">
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className={mini} aria-label="Move up">Up</button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} className={mini} aria-label="Move down">Down</button>
            <button type="button" onClick={() => set(i, { depth: r.depth === 0 ? 1 : 0 })} disabled={i === 0} className={mini}>
              {r.depth === 0 ? "Nest" : "Unnest"}
            </button>
            <button type="button" onClick={() => remove(i)} className={mini + " text-danger hover:bg-danger-soft"}>Remove</button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <Button type="button" variant="secondary" disabled={rows.length >= MAX_ITEMS} onClick={() => setRows((rs) => [...rs, { label: "", href: "/", depth: 0 }])}>
          Add item
        </Button>
        <Button type="submit" loading={pending}>{pending ? "Saving..." : "Save menu"}</Button>
      </div>
    </form>
  );
}
