"use client";

import { memo, useId } from "react";
import { isSafeUrl } from "@/components/blocks/safe-core";
import { Input, Select, Switch, Textarea, cn } from "@/components/ui";
import { NumberInput } from "../controls/NumberInput";
import { FieldShell } from "./FieldShell";
import { useFieldEnv, type FieldProps } from "./env";

export const TextField = memo(function TextField({ spec, value, onChange }: FieldProps) {
  const id = useId();
  const str = typeof value === "string" ? value : "";
  const isUrl = spec.kind === "url";
  const error = isUrl && str && !isSafeUrl(str) ? "Use an https:// URL or a /path" : null;
  return (
    <FieldShell id={id} label={spec.label} help={spec.help} error={error} required={spec.required}>
      {spec.kind === "textarea" ? (
        <Textarea id={id} rows={3} maxLength={spec.max} placeholder={spec.placeholder} value={str} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input
          id={id}
          type="text"
          inputMode={isUrl ? "url" : undefined}
          maxLength={spec.max}
          placeholder={spec.placeholder}
          value={str}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </FieldShell>
  );
});

export const NumberField = memo(function NumberField({ spec, value, onChange }: FieldProps) {
  return (
    <FieldShell label={spec.label} help={spec.help} required={spec.required} as="fieldset">
      <NumberInput
        label={spec.label}
        compact
        value={typeof value === "number" ? value : undefined}
        min={spec.min ?? -1_000_000}
        max={spec.max ?? 1_000_000}
        step={spec.step}
        allowEmpty={false}
        onChange={(n) => onChange(n ?? (spec.default ?? 0))}
      />
    </FieldShell>
  );
});

export const RangeField = memo(function RangeField({ spec, value, onChange }: FieldProps) {
  const id = useId();
  const min = spec.min ?? 0;
  const max = spec.max ?? 100;
  const n = typeof value === "number" ? value : Number(spec.default ?? min);
  return (
    <FieldShell id={id} label={spec.label} help={spec.help}>
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={spec.step ?? 1}
          value={n}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-2 min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
        />
        <Input
          type="number"
          aria-label={`${spec.label} value`}
          min={min}
          max={max}
          step={spec.step ?? 1}
          value={n}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
          }}
          className="h-8 w-20 shrink-0 px-2"
        />
      </div>
    </FieldShell>
  );
});

export const SelectField = memo(function SelectField({ spec, value, onChange }: FieldProps) {
  const id = useId();
  const name = useId();
  const options = spec.options ?? [];
  const cur = typeof value === "string" ? value : "";
  const labelOf = (o: string) => spec.optionLabels?.[o] ?? o.charAt(0).toUpperCase() + o.slice(1);
  if (options.length <= 4) {
    return (
      <FieldShell label={spec.label} help={spec.help} as="fieldset">
        <div className="flex w-full rounded-lg bg-surface-muted p-0.5">
          {options.map((o) => (
            <label key={o} className="min-w-0 flex-1">
              <input type="radio" name={name} value={o} checked={cur === o} onChange={() => onChange(o)} className="peer sr-only" />
              <span
                className={cn(
                  "flex h-8 cursor-pointer items-center justify-center truncate rounded-md px-2 text-[13px] text-muted transition-colors hover:text-text",
                  "peer-checked:bg-surface peer-checked:font-medium peer-checked:text-text peer-checked:shadow-sm",
                  "peer-focus-visible:outline-2 peer-focus-visible:outline-ring",
                )}
              >
                {labelOf(o)}
              </span>
            </label>
          ))}
        </div>
      </FieldShell>
    );
  }
  return (
    <FieldShell id={id} label={spec.label} help={spec.help}>
      <Select id={id} value={cur} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {labelOf(o)}
          </option>
        ))}
      </Select>
    </FieldShell>
  );
});

export const SwitchField = memo(function SwitchField({ spec, value, onChange }: FieldProps) {
  return (
    <div className="space-y-1">
      <Switch checked={value === true} onChange={(e) => onChange(e.target.checked)} label={spec.label} />
      {spec.help && <p className="text-xs text-muted">{spec.help}</p>}
    </div>
  );
});

export const CollectionField = memo(function CollectionField({ spec, value, onChange }: FieldProps) {
  const id = useId();
  const { collections } = useFieldEnv();
  const cur = typeof value === "string" ? value : "";
  const known = collections.some((c) => c.slug === cur);
  return (
    <FieldShell id={id} label={spec.label} help={spec.help} required={spec.required}>
      <Select id={id} value={cur} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select a collection...</option>
        {cur && !known && <option value={cur}>{cur} (not found)</option>}
        {collections.map((c) => (
          <option key={c.slug} value={c.slug}>
            {c.title}
          </option>
        ))}
      </Select>
    </FieldShell>
  );
});
