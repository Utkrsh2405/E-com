"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { changePassword } from "@/lib/users/actions";
import { passwordStrength } from "@/lib/users/password";
import { Feedback } from "./Feedback";

const BAR = ["bg-danger", "bg-danger", "bg-warning", "bg-success", "bg-success"];

export function StrengthMeter({ value }: { value: string }) {
  const s = passwordStrength(value);
  return (
    <div aria-live="polite" className="mt-2">
      <div className="flex gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${value && i < s.score ? BAR[s.score] : "bg-border"}`} />
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">{value ? `Strength: ${s.label}` : "Use a long, unique passphrase."}</p>
    </div>
  );
}

export function PasswordForm({ hasPassword, minLength }: { hasPassword: boolean; minLength: number }) {
  const [state, action, pending] = useActionState(changePassword, undefined);
  const [next, setNext] = useState("");
  return (
    <form action={action} className="space-y-4">
      {hasPassword && (
        <Field label="Current password" htmlFor="pw-current" required error={state?.fieldErrors?.current}>
          <Input id="pw-current" name="current" type="password" autoComplete="current-password" required maxLength={200} />
        </Field>
      )}
      <Field label="New password" htmlFor="pw-next" required hint={`At least ${minLength} characters, with letters and numbers.`} error={state?.fieldErrors?.next}>
        <Input id="pw-next" name="next" type="password" autoComplete="new-password" required minLength={minLength} maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} />
        <StrengthMeter value={next} />
      </Field>
      <Field label="Confirm new password" htmlFor="pw-confirm" required error={state?.fieldErrors?.confirm}>
        <Input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" required maxLength={128} />
      </Field>
      <Feedback state={state} />
      <Button type="submit" loading={pending}>{hasPassword ? "Change password" : "Set password"}</Button>
    </form>
  );
}
