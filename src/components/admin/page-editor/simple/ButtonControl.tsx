"use client";

import { memo, useId, useState } from "react";
import { Input, Select, cn } from "@/components/ui";
import { FieldShell } from "../fields/FieldShell";
import { useFieldEnv, type FieldProps } from "../fields/env";
import { isObj } from "../util";
import { destinationHref, linkProblem, parseDestination, type DestKind } from "./destinations";

const KINDS: DestKind[] = ["none", "home", "products", "collection", "cart", "contact", "external"];
const LABEL: Record<DestKind, string> = {
  none: "Choose a place...",
  home: "Home",
  products: "All products",
  collection: "A collection...",
  cart: "Cart",
  contact: "Contact page",
  external: "A web address...",
};

/** "Where does it go?" dropdown of common places. Writes a validated href string (or keeps the old one while incomplete). */
export const DestinationPicker = memo(function DestinationPicker({ value, onChange, label = "Where does it go?" }: { value: string; onChange: (href: string) => void; label?: string }) {
  const { collections } = useFieldEnv();
  const id = useId();
  const cur = parseDestination(value);
  const [ext, setExt] = useState(cur.kind === "external" ? (cur.url ?? "") : "");
  const [kind, setKind] = useState<DestKind>(cur.kind);
  const problem = kind === "external" ? linkProblem(ext) : kind === "collection" && !cur.collection ? "Pick which collection." : null;
  const pick = (k: DestKind) => {
    setKind(k);
    if (k === "collection") {
      const first = collections[0]?.slug;
      if (first) onChange(destinationHref({ kind: "collection", collection: first }) ?? "");
    } else if (k !== "external") onChange(destinationHref({ kind: k }) ?? "");
  };
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-[13px] font-medium text-text">
        {label}
      </label>
      <Select id={id} value={kind} onChange={(e) => pick(e.target.value as DestKind)} className="h-11 text-base">
        {KINDS.map((k) => (
          <option key={k} value={k}>
            {LABEL[k]}
          </option>
        ))}
      </Select>
      {kind === "collection" && (
        <Select aria-label="Which collection?" value={cur.collection ?? ""} onChange={(e) => onChange(destinationHref({ kind: "collection", collection: e.target.value }) ?? "")} className="h-11 text-base">
          {!cur.collection && <option value="">Choose a collection...</option>}
          {collections.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.title}
            </option>
          ))}
        </Select>
      )}
      {kind === "external" && (
        <Input
          aria-label="Web address"
          aria-invalid={problem ? true : undefined}
          value={ext}
          placeholder="https://example.com"
          onChange={(e) => {
            setExt(e.target.value);
            const href = destinationHref({ kind: "external", url: e.target.value });
            if (href !== null) onChange(href);
          }}
          className="h-11 text-base"
        />
      )}
      {problem && (
        <p role="alert" className="text-[13px] text-danger">
          {problem}
        </p>
      )}
    </div>
  );
});

export type Btn = { label: string; href: string; style?: string };
export const asBtn = (v: unknown): Btn => (isObj(v) ? { label: String(v.label ?? ""), href: String(v.href ?? ""), style: typeof v.style === "string" ? v.style : undefined } : { label: "", href: "" });

/** Button text + destination, with a live preview of the button. */
export function ButtonEditor({ value, onChange, title }: { value: Btn; onChange: (b: Btn) => void; title?: string }) {
  const id = useId();
  const empty = !value.label.trim();
  const secondary = value.style === "secondary" || value.style === "outline";
  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-muted/40 p-3">
      {title && <p className="text-sm font-semibold text-text">{title}</p>}
      <div aria-hidden="true" className="flex min-h-14 items-center justify-center rounded-lg border border-dashed border-border bg-surface">
        <span className={cn("inline-flex h-10 items-center rounded-lg px-5 text-sm font-semibold", secondary ? "border border-border-strong text-text" : "bg-accent text-accent-foreground", empty && "opacity-50")}>{empty ? "Button text" : value.label}</span>
      </div>
      <div>
        <label htmlFor={id} className="mb-1 block text-[13px] font-medium text-text">
          Button text
        </label>
        <Input id={id} value={value.label} maxLength={60} placeholder="e.g. Shop now" onChange={(e) => onChange({ ...value, label: e.target.value })} className="h-11 text-base" />
      </div>
      <DestinationPicker value={value.href} onChange={(href) => onChange({ ...value, href })} />
    </div>
  );
}

/** One button ({label, href}) - the `link` / `primary` / `secondary` field kinds. */
export const SimpleLinkField = memo(function SimpleLinkField({ spec, value, onChange }: FieldProps) {
  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <ButtonEditor value={asBtn(value)} onChange={(b) => onChange({ label: b.label, href: b.href })} />
    </FieldShell>
  );
});

/** A list of buttons (the `ctas` items field). Each keeps its style. */
export const SimpleButtonsField = memo(function SimpleButtonsField({ spec, value, onChange }: FieldProps) {
  const list = Array.isArray(value) ? (value as unknown[]).map(asBtn) : [];
  const max = spec.maxItems ?? 3;
  const set = (i: number, b: Btn) => onChange(list.map((x, j) => (j === i ? { ...b, style: b.style ?? "primary" } : x)));
  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <div className="space-y-3">
        {list.map((b, i) => (
          <div key={i} className="space-y-1">
            <ButtonEditor value={b} onChange={(nb) => set(i, nb)} title={list.length > 1 ? `Button ${i + 1}` : undefined} />
            <button type="button" className="rounded px-1 text-[13px] font-medium text-danger hover:underline focus-visible:outline-2 focus-visible:outline-ring" onClick={() => onChange(list.filter((_, j) => j !== i))}>
              Remove this button
            </button>
          </div>
        ))}
        {list.length < max && (
          <button
            type="button"
            className="inline-flex h-10 items-center rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => onChange([...list, { label: "Shop now", href: "/products", style: list.length ? "secondary" : "primary" }])}
          >
            + Add a button
          </button>
        )}
      </div>
    </FieldShell>
  );
});
