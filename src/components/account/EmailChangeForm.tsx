"use client";

import { useActionState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { confirmEmailChange, requestEmailChange } from "@/lib/users/actions";
import { Feedback } from "./Feedback";

export function EmailChangeForm({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const [reqState, reqAction, reqPending] = useActionState(requestEmailChange, undefined);
  const [confState, confAction, confPending] = useActionState(confirmEmailChange, undefined);
  const pending = confState?.pendingEmail ?? reqState?.pendingEmail;
  const done = confState?.ok;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">
        Current email: <span className="font-medium text-text">{email}</span>
      </p>
      {!done && (
        <form action={reqAction} className="space-y-4">
          <Field label="New email address" htmlFor="ec-email" required error={reqState?.fieldErrors?.email}>
            <Input id="ec-email" name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={pending ?? ""} />
          </Field>
          {hasPassword && (
            <Field label="Current password" htmlFor="ec-current" required error={reqState?.fieldErrors?.current}>
              <Input id="ec-current" name="current" type="password" autoComplete="current-password" required maxLength={200} />
            </Field>
          )}
          {!reqState?.ok && <Feedback state={reqState} />}
          <Button type="submit" variant="secondary" loading={reqPending}>Send verification code</Button>
        </form>
      )}
      {pending && !done && (
        <form action={confAction} className="space-y-4 rounded-lg border border-border bg-surface-muted p-4">
          <input type="hidden" name="email" value={pending} />
          <Field label="6-digit code" htmlFor="ec-code" required hint={`Sent to ${pending}.`}>
            <Input id="ec-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="max-w-40 tracking-[0.4em]" />
          </Field>
          <Feedback state={confState ?? reqState} />
          <Button type="submit" loading={confPending}>Confirm new email</Button>
        </form>
      )}
      {done && <Feedback state={confState} />}
    </div>
  );
}
