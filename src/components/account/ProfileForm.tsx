"use client";

import { useActionState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { updateProfile } from "@/lib/users/actions";
import { Feedback } from "./Feedback";

export function ProfileForm({ name, email, phone, withPhone }: { name: string; email: string; phone?: string | null; withPhone?: boolean }) {
  const [state, action, pending] = useActionState(updateProfile, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field label="Display name" htmlFor="pf-name" required error={state?.fieldErrors?.name}>
        <Input id="pf-name" name="name" defaultValue={name} maxLength={80} required autoComplete="name" aria-invalid={!!state?.fieldErrors?.name} />
      </Field>
      <Field label="Email" htmlFor="pf-email" hint="Change your email under Security.">
        <Input id="pf-email" value={email} readOnly disabled />
      </Field>
      {withPhone && (
        <Field label="Phone" htmlFor="pf-phone" error={state?.fieldErrors?.phone}>
          <Input id="pf-phone" name="phone" type="tel" defaultValue={phone ?? ""} maxLength={20} autoComplete="tel" aria-invalid={!!state?.fieldErrors?.phone} />
        </Field>
      )}
      <Feedback state={state} />
      <Button type="submit" loading={pending}>Save changes</Button>
    </form>
  );
}
