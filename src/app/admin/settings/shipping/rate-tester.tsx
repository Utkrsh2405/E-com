"use client";

import { useActionState } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, Field, Input, Select } from "@/components/ui";
import { COUNTRIES, INDIAN_STATES } from "@/lib/markets/countries";
import { testRates } from "./actions";

export default function RateTester() {
  const [res, action, pending] = useActionState(testRates, undefined);
  return (
    <Card>
      <CardHeader title="Rate tester" description="Runs the exact engine the storefront uses. Enter a destination and cart to see the options a customer would get." />
      <CardBody>
        <form action={action} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Country" htmlFor="t-country">
            <Select id="t-country" name="country" defaultValue="IN">
              {COUNTRIES.map((c) => (
                <option key={c.iso2} value={c.iso2}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="State (India)" htmlFor="t-state" hint="Blank = detect from pincode">
            <Select id="t-state" name="state" defaultValue="">
              <option value="">Auto / none</option>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>{s.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Pincode" htmlFor="t-pin">
            <Input id="t-pin" name="postalCode" inputMode="numeric" maxLength={12} placeholder="560001" />
          </Field>
          <Field label="Cart subtotal (INR)" htmlFor="t-sub">
            <Input id="t-sub" name="subtotal" inputMode="decimal" defaultValue="500" />
          </Field>
          <Field label="Cart weight (g)" htmlFor="t-w">
            <Input id="t-w" name="weightGrams" inputMode="numeric" defaultValue="500" />
          </Field>
          <div className="flex items-end gap-4">
            <Checkbox name="cod" label="Paying by COD" />
            <Button type="submit" variant="primary" loading={pending}>Test</Button>
          </div>
        </form>

        <div className="mt-5" aria-live="polite">
          {res?.error && <Alert tone="danger">{res.error}</Alert>}
          {res?.detectedState && <p className="mb-2 text-xs text-muted">Detected state from pincode: {res.detectedState}</p>}
          {res?.options && res.options.length === 0 && (
            <Alert tone="warning" title="No shipping options">Customers like this could not check out. Add a zone covering this destination or widen a rate band.</Alert>
          )}
          {res?.options && res.options.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {res.options.map((o, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <p className="font-medium text-text">{o.name}</p>
                    <p className="text-xs text-muted">{[o.zone, o.eta, o.cod].filter(Boolean).join(" · ")}</p>
                  </div>
                  <Badge tone={o.free ? "success" : "neutral"}>{o.price}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
