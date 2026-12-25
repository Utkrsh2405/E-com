"use client";

import { useActionState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Select } from "@/components/ui";
import { COUNTRIES, INDIAN_STATES } from "@/lib/markets/countries";
import { testTax } from "./actions";

export default function TaxTester() {
  const [res, action, pending] = useActionState(testTax, undefined);
  const r = res?.result;
  return (
    <Card>
      <CardHeader title="Tax calculator" description="Test how your rules apply to a sample cart line, including CGST+SGST vs IGST for India." />
      <CardBody>
        <form action={action} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Country" htmlFor="x-country">
            <Select id="x-country" name="country" defaultValue="IN">
              {COUNTRIES.map((c) => (
                <option key={c.iso2} value={c.iso2}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="State (India)" htmlFor="x-state">
            <Select id="x-state" name="state" defaultValue="">
              <option value="">Unknown</option>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>{s.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Price mode" htmlFor="x-mode">
            <Select id="x-mode" name="mode" defaultValue="rule">
              <option value="rule">Follow each rule</option>
              <option value="inclusive">Prices include tax</option>
              <option value="exclusive">Prices exclude tax</option>
            </Select>
          </Field>
          <Field label="Unit price (INR)" htmlFor="x-price" required>
            <Input id="x-price" name="price" inputMode="decimal" defaultValue="1000" required />
          </Field>
          <Field label="Quantity" htmlFor="x-qty">
            <Input id="x-qty" name="quantity" inputMode="numeric" defaultValue="1" />
          </Field>
          <Field label="Shipping (INR)" htmlFor="x-ship">
            <Input id="x-ship" name="shipping" inputMode="decimal" defaultValue="0" />
          </Field>
          <Field label="HSN code" htmlFor="x-hsn">
            <Input id="x-hsn" name="hsn" inputMode="numeric" maxLength={8} />
          </Field>
          <Field label="Product type" htmlFor="x-type">
            <Input id="x-type" name="productType" maxLength={60} />
          </Field>
          <div className="flex items-end">
            <Button type="submit" variant="primary" loading={pending}>Calculate</Button>
          </div>
        </form>
        <div className="mt-5" aria-live="polite">
          {res?.error && <Alert tone="danger">{res.error}</Alert>}
          {r && (
            <div className="rounded-lg border border-border p-4 text-sm">
              <div className="flex flex-wrap gap-x-8 gap-y-1">
                <span>Total excl. tax: <strong>{r.exTax}</strong></span>
                <span>Tax: <strong>{r.tax}</strong></span>
                <span>Total payable: <strong>{r.total}</strong></span>
              </div>
              {r.breakdown.length === 0 ? (
                <p className="mt-2 text-muted">No tax rule matched, so no tax applies.</p>
              ) : (
                <ul className="mt-2 divide-y divide-border">
                  {r.breakdown.map((b) => (
                    <li key={b.name + b.ratePct} className="flex justify-between py-1.5">
                      <span>{b.name} @ {b.ratePct}%</span>
                      <span>{b.amount}</span>
                    </li>
                  ))}
                </ul>
              )}
              {r.split && <p className="mt-2 text-xs text-muted">{r.split}</p>}
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
