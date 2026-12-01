"use client";

import { memo, useEffect, useId, useState } from "react";
import { HEX_RE } from "@/components/blocks/shared";
import { isSafeUrl } from "@/components/blocks/safe-core";
import { Input, Select, cn } from "@/components/ui";
import { ColorPicker } from "../controls/ColorPicker";
import { isObj } from "../util";
import { FieldShell } from "./FieldShell";
import { useFieldEnv, type FieldProps } from "./env";

/** Brand/design-token swatches (values mirror the tokens in globals.css, light theme). */
const SWATCHES: { name: string; hex: string }[] = [
  { name: "Accent", hex: "#4f46e5" },
  { name: "Success", hex: "#15803d" },
  { name: "Warning", hex: "#b45309" },
  { name: "Danger", hex: "#b91c1c" },
  { name: "Info", hex: "#1d4ed8" },
  { name: "Black", hex: "#171717" },
  { name: "Gray", hex: "#f4f4f5" },
  { name: "White", hex: "#ffffff" },
];

/** Controlled hex colour editor: swatches, native picker and a validated hex input. Commits only valid hex values. */
export const ColorInput = memo(function ColorInput({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) {
  const id = useId();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const invalid = text !== "" && !HEX_RE.test(text);
  const picker = HEX_RE.test(value) ? (value.length === 4 ? "#" + [...value.slice(1)].map((c) => c + c).join("") : value) : "#ffffff";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label} swatches`}>
        {SWATCHES.map((s) => (
          <button
            key={s.hex}
            type="button"
            title={`${s.name} ${s.hex}`}
            aria-label={`${s.name} ${s.hex}`}
            aria-pressed={value.toLowerCase() === s.hex}
            onClick={() => onChange(s.hex)}
            style={{ backgroundColor: s.hex }}
            className={cn("h-7 w-7 rounded-full border border-border-strong focus-visible:outline-2 focus-visible:outline-ring", value.toLowerCase() === s.hex && "ring-2 ring-accent ring-offset-2")}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${label} picker`} value={picker} onChange={(e) => onChange(e.target.value)} className="h-9 w-10 shrink-0 cursor-pointer rounded border border-border-strong bg-transparent p-0.5" />
        <Input
          id={id}
          aria-label={`${label} hex`}
          value={text}
          maxLength={7}
          placeholder="#1a2b3c"
          aria-invalid={invalid ? true : undefined}
          onChange={(e) => {
            const v = e.target.value.trim();
            setText(v);
            if (HEX_RE.test(v)) onChange(v);
          }}
          className="h-9 font-mono"
        />
      </div>
      {invalid && (
        <p role="alert" className="text-xs text-danger">
          Use a hex color like #1a2b3c
        </p>
      )}
    </div>
  );
});

export const ColorField = memo(function ColorField({ spec, value, onChange }: FieldProps) {
  return (
    <div className="space-y-1">
      <ColorPicker label={spec.label} allowEmpty={!spec.required} value={typeof value === "string" ? value : undefined} onChange={(v) => onChange(v ?? "")} />
      {spec.help && <p className="text-xs text-muted">{spec.help}</p>}
    </div>
  );
});

export const LinkField = memo(function LinkField({ spec, value, onChange }: FieldProps) {
  const labelId = useId();
  const hrefId = useId();
  const quickId = useId();
  const { collections } = useFieldEnv();
  const v = isObj(value) ? value : {};
  const label = String(v.label ?? "");
  const href = String(v.href ?? "");
  const err = href && !isSafeUrl(href) ? "Use an https:// URL or a /path (no javascript:, data: or //)" : null;
  const quick = [
    { href: "/", name: "Home" },
    { href: "/products", name: "All products" },
    { href: "/cart", name: "Cart" },
    ...collections.map((c) => ({ href: `/collections/${c.slug}`, name: `Collection: ${c.title}` })),
  ];
  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <div className="space-y-2 rounded-lg border border-border bg-surface-muted/40 p-2">
        <div>
          <label htmlFor={labelId} className="mb-1 block text-xs font-medium text-muted">
            Label
          </label>
          <Input id={labelId} value={label} maxLength={60} onChange={(e) => onChange({ label: e.target.value, href })} className="h-9" />
        </div>
        <div>
          <label htmlFor={hrefId} className="mb-1 block text-xs font-medium text-muted">
            Link
          </label>
          <Input id={hrefId} value={href} maxLength={2048} placeholder="https://... or /path" aria-invalid={err ? true : undefined} onChange={(e) => onChange({ label, href: e.target.value })} className="h-9" />
          {err && (
            <p role="alert" className="mt-1 text-xs text-danger">
              {err}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={quickId} className="mb-1 block text-xs font-medium text-muted">
            Quick pick
          </label>
          <Select id={quickId} value="" onChange={(e) => e.target.value && onChange({ label, href: e.target.value })} className="h-9">
            <option value="">Internal page...</option>
            {quick.map((q) => (
              <option key={q.href} value={q.href}>
                {q.name} ({q.href})
              </option>
            ))}
          </Select>
        </div>
      </div>
    </FieldShell>
  );
});
