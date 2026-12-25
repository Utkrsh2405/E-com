"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Checkbox, Field, Input, Select, Switch } from "@/components/ui";
import { COUNTRIES, INDIAN_STATES } from "@/lib/markets/countries";
import { saveTaxRule } from "./actions";

export type RuleView = {
  id: string;
  name: string;
  country: string;
  state: string | null;
  rateBp: number;
  inclusive: boolean;
  hsnPrefix: string | null;
  productType: string | null;
  isActive: boolean;
};

export default function RuleForm({ initial }: { initial?: RuleView }) {
  const [res, action, pending] = useActionState(saveTaxRule, undefined);
  const [country, setCountry] = useState(initial?.country ?? "IN");
  const fe = res?.fieldErrors ?? {};
  const k = initial?.id ?? "new";
  return (
    <form action={action} className="space-y-4">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Rule name" htmlFor={`tn-${k}`} error={fe.name} required>
          <Input id={`tn-${k}`} name="name" defaultValue={initial?.name} maxLength={80} placeholder="GST 18%" required />
        </Field>
        <Field label="Country" htmlFor={`tc-${k}`} error={fe.country}>
          <Select id={`tc-${k}`} name="country" value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="*">Everywhere (fallback)</option>
            {COUNTRIES.map((c) => (
              <option key={c.iso2} value={c.iso2}>{c.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="State / region" htmlFor={`ts-${k}`} hint="Optional, beats country-wide rules" error={fe.state}>
          {country === "IN" ? (
            <Select id={`ts-${k}`} name="state" defaultValue={initial?.state ?? ""}>
              <option value="">All states</option>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>{s.name}</option>
              ))}
            </Select>
          ) : (
            <Input id={`ts-${k}`} name="state" defaultValue={initial?.state ?? ""} maxLength={60} disabled={country === "*"} />
          )}
        </Field>
        <Field label="Rate (%)" htmlFor={`tr-${k}`} error={fe.ratePct} required>
          <Input id={`tr-${k}`} name="ratePct" inputMode="decimal" defaultValue={initial ? String(initial.rateBp / 100) : ""} placeholder="18" required />
        </Field>
        <Field label="HSN prefix" htmlFor={`th-${k}`} hint="Only products whose HSN starts with this" error={fe.hsnPrefix}>
          <Input id={`th-${k}`} name="hsnPrefix" inputMode="numeric" defaultValue={initial?.hsnPrefix ?? ""} maxLength={8} placeholder="6109" />
        </Field>
        <Field label="Product type" htmlFor={`tp-${k}`} hint="Optional exact match" error={fe.productType}>
          <Input id={`tp-${k}`} name="productType" defaultValue={initial?.productType ?? ""} maxLength={60} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <Checkbox name="inclusive" defaultChecked={initial?.inclusive ?? true} label="Prices include this tax" />
        <Switch name="isActive" defaultChecked={initial?.isActive ?? true} label="Active" />
      </div>
      {res?.error && <Alert tone="danger">{res.error}</Alert>}
      {res?.ok && <Alert tone="success">{res.ok}</Alert>}
      <Button type="submit" variant="primary" size="sm" loading={pending}>{initial ? "Save rule" : "Add rule"}</Button>
    </form>
  );
}
