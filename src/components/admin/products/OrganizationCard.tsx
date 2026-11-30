"use client";

import { useId, useMemo, useState } from "react";
import { Card, CardBody, CardHeader, Field, Input, Button } from "@/components/ui";
import { TagInput } from "./TagInput";
import type { EditorState, Facets } from "./types";

type Props = {
  s: EditorState;
  set: (p: Partial<EditorState>) => void;
  facets: Facets;
  fe: Record<string, string>;
};

export function OrganizationCard({ s, set, facets, fe }: Props) {
  const vendorList = useId();
  const typeList = useId();
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(facets.collections.map((c) => [c.id, c.title])), [facets.collections]);
  const results = useMemo(() => {
    const n = q.trim().toLowerCase();
    const have = new Set(s.collectionIds);
    return facets.collections.filter((c) => !have.has(c.id) && (!n || c.title.toLowerCase().includes(n))).slice(0, 8);
  }, [q, facets.collections, s.collectionIds]);

  return (
    <Card>
      <CardHeader title="Organization" description="Group and find this product faster." />
      <CardBody className="space-y-5">
        <Field label="Vendor" htmlFor="vendor">
          <Input id="vendor" list={vendorList} value={s.vendor} maxLength={100} onChange={(e) => set({ vendor: e.target.value })} autoComplete="off" />
          <datalist id={vendorList}>{facets.vendors.map((v) => <option key={v} value={v} />)}</datalist>
        </Field>
        <Field label="Product type" htmlFor="productType">
          <Input id="productType" list={typeList} value={s.productType} maxLength={100} onChange={(e) => set({ productType: e.target.value })} autoComplete="off" />
          <datalist id={typeList}>{facets.types.map((v) => <option key={v} value={v} />)}</datalist>
        </Field>
        <Field label="Tags" error={fe.tags}>
          <TagInput value={s.tags} onChange={(tags) => set({ tags })} suggestions={facets.tags} />
        </Field>
        <div>
          <p className="mb-1.5 text-[13px] font-medium text-text">Collections</p>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {s.collectionIds.length === 0 && <span className="text-xs text-muted">Not in any collection yet.</span>}
            {s.collectionIds.map((id) => (
              <span key={id} className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-xs ring-1 ring-border">
                {byId.get(id) ?? "Unknown collection"}
                <button type="button" aria-label={`Remove from ${byId.get(id) ?? "collection"}`} className="text-muted hover:text-danger" onClick={() => set({ collectionIds: s.collectionIds.filter((c) => c !== id) })}>x</button>
              </span>
            ))}
          </div>
          {facets.collections.length === 0 ? (
            <p className="text-xs text-muted">No collections exist yet. Create one under Collections.</p>
          ) : (
            <>
              <Input aria-label="Search collections to add" placeholder="Add to collection..." value={q} onChange={(e) => setQ(e.target.value)} />
              {q.trim() && (
                <ul className="mt-1 max-h-44 overflow-auto rounded-lg border border-border bg-surface p-1">
                  {results.length === 0 && <li className="px-2 py-1.5 text-xs text-muted">No matching collections</li>}
                  {results.map((c) => (
                    <li key={c.id}>
                      <Button type="button" variant="ghost" size="sm" className="w-full justify-start" onClick={() => { set({ collectionIds: [...s.collectionIds, c.id] }); setQ(""); }}>
                        + {c.title}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
