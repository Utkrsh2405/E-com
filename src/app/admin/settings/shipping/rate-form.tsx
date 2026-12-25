"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Checkbox, Field, Input, Select, Switch } from "@/components/ui";
import { fromMinor } from "@/lib/shipping/money";
import { saveRate } from "./actions";

export type RateView = {
  id: string;
  name: string;
  type: "FLAT" | "WEIGHT_BASED" | "PRICE_BASED" | "FREE" | "PICKUP";
  pricePaise: number;
  currency: string | null;
  minWeightGrams: number | null;
  maxWeightGrams: number | null;
  minSubtotalPaise: number | null;
  maxSubtotalPaise: number | null;
  freeOverPaise: number | null;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  codAvailable: boolean;
  codFeePaise: number;
  isActive: boolean;
};

const TYPES = [
  ["FLAT", "Flat rate"],
  ["WEIGHT_BASED", "Based on weight"],
  ["PRICE_BASED", "Based on order price"],
  ["FREE", "Free shipping"],
  ["PICKUP", "Store pickup"],
] as const;

export default function RateForm({ zoneId, initial }: { zoneId: string; initial?: RateView }) {
  const [state, action, pending] = useActionState(saveRate, undefined);
  const [type, setType] = useState<RateView["type"]>(initial?.type ?? "FLAT");
  const [cod, setCod] = useState(initial?.codAvailable ?? true);
  const cur = initial?.currency || "INR";
  const m = (v: number | null | undefined) => fromMinor(v, cur);
  const fe = state?.fieldErrors ?? {};
  const k = initial?.id ?? "new" + zoneId;
  const err = (f: string) => fe[f];

  return (
    <form action={action} className="space-y-4">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="zoneId" value={zoneId} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Rate name" htmlFor={`rn-${k}`} error={err("name")} required>
          <Input id={`rn-${k}`} name="name" defaultValue={initial?.name} maxLength={80} placeholder="Standard delivery" required />
        </Field>
        <Field label="Type" htmlFor={`rt-${k}`}>
          <Select id={`rt-${k}`} name="type" value={type} onChange={(e) => setType(e.target.value as RateView["type"])}>
            {TYPES.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Select>
        </Field>
        <Field label="Currency" htmlFor={`rc-${k}`} hint="Blank = store currency (INR)" error={err("currency")}>
          <Input id={`rc-${k}`} name="currency" defaultValue={initial?.currency ?? ""} maxLength={3} placeholder="INR" className="uppercase" />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {type !== "FREE" && (
          <Field label={type === "PICKUP" ? "Pickup fee" : "Price"} htmlFor={`rp-${k}`} error={err("price")}>
            <Input id={`rp-${k}`} name="price" inputMode="decimal" defaultValue={m(initial?.pricePaise)} placeholder="0.00" />
          </Field>
        )}
        {type !== "PICKUP" && (
          <Field label={type === "FREE" ? "Free when subtotal is at least" : "Free over"} htmlFor={`rf-${k}`} hint="Subtotal at/above this ships free (inclusive)" error={err("freeOver")}>
            <Input id={`rf-${k}`} name="freeOver" inputMode="decimal" defaultValue={m(initial?.freeOverPaise)} placeholder="Optional" />
          </Field>
        )}
      </div>

      {(type === "WEIGHT_BASED" || type === "FLAT") && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Min weight (g)" htmlFor={`rw1-${k}`} hint="Inclusive" error={err("minWeightGrams")}>
            <Input id={`rw1-${k}`} name="minWeightGrams" inputMode="numeric" defaultValue={initial?.minWeightGrams ?? ""} />
          </Field>
          <Field label="Max weight (g)" htmlFor={`rw2-${k}`} hint="Exclusive: 500 means up to 499 g" error={err("maxWeightGrams")}>
            <Input id={`rw2-${k}`} name="maxWeightGrams" inputMode="numeric" defaultValue={initial?.maxWeightGrams ?? ""} />
          </Field>
        </div>
      )}
      {(type === "PRICE_BASED" || type === "FLAT") && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Min subtotal" htmlFor={`rs1-${k}`} hint="Inclusive" error={err("minSubtotal")}>
            <Input id={`rs1-${k}`} name="minSubtotal" inputMode="decimal" defaultValue={m(initial?.minSubtotalPaise)} />
          </Field>
          <Field label="Max subtotal" htmlFor={`rs2-${k}`} hint="Exclusive" error={err("maxSubtotal")}>
            <Input id={`rs2-${k}`} name="maxSubtotal" inputMode="decimal" defaultValue={m(initial?.maxSubtotalPaise)} />
          </Field>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Delivery min (days)" htmlFor={`re1-${k}`} error={err("etaMinDays")}>
          <Input id={`re1-${k}`} name="etaMinDays" inputMode="numeric" defaultValue={initial?.etaMinDays ?? ""} />
        </Field>
        <Field label="Delivery max (days)" htmlFor={`re2-${k}`} error={err("etaMaxDays")}>
          <Input id={`re2-${k}`} name="etaMaxDays" inputMode="numeric" defaultValue={initial?.etaMaxDays ?? ""} />
        </Field>
      </div>

      <div className="flex flex-wrap items-end gap-6">
        <Checkbox name="codAvailable" checked={cod} onChange={(e) => setCod(e.target.checked)} label="Cash on delivery allowed" />
        {cod && (
          <Field label="COD fee" htmlFor={`rcf-${k}`} error={err("codFee")} className="w-40">
            <Input id={`rcf-${k}`} name="codFee" inputMode="decimal" defaultValue={m(initial?.codFeePaise)} placeholder="0.00" />
          </Field>
        )}
        <Switch name="isActive" defaultChecked={initial?.isActive ?? true} label="Active" />
      </div>

      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.ok && <Alert tone="success">{state.ok}</Alert>}
      <Button type="submit" variant="primary" size="sm" loading={pending}>
        {initial?.id ? "Save rate" : "Add rate"}
      </Button>
    </form>
  );
}
