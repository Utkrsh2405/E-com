"use client";

import { useActionState } from "react";
import { adjustGiftCard } from "@/lib/discounts/gift-actions";
import { Alert, Button, Field, Input } from "@/components/ui";

export default function AdjustForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(adjustGiftCard, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Adjust balance (₹)" htmlFor="adj-delta" hint="Positive adds, negative deducts. e.g. 250 or -100"><Input id="adj-delta" name="delta" inputMode="decimal" required /></Field>
      <Field label="Reason" htmlFor="adj-note" required><Input id="adj-note" name="note" maxLength={300} required /></Field>
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.ok && <Alert tone="success">{state.ok}</Alert>}
      <Button type="submit" variant="secondary" loading={pending}>Apply adjustment</Button>
    </form>
  );
}
