"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { requestReset, resetPassword, type ResetRequestState, type ResetState } from "./actions";
import { Alert, Button, ButtonLink, Field, Input } from "@/components/ui";
import { backToSignIn } from "@/lib/auth/portal";
import { OtpInput, PasswordInput, StrengthMeter, useCountdown } from "@/app/login/_components/fields";

export function ForgotForm({ minPasswordLength, portal = "customer" }: { minPasswordLength: number; portal?: "staff" | "customer" }) {
  const [req, reqAction, reqPending] = useActionState<ResetRequestState, FormData>(requestReset, { step: "email" });
  const [res, resAction, resPending] = useActionState<ResetState, FormData>(resetPassword, {});
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const left = useCountdown(req.sentAt);

  if (res.done) {
    return (
      <div className="space-y-5">
        <Alert tone="success">Your password was updated. Sign in with your new password.</Alert>
        <ButtonLink href={backToSignIn(portal, "reset=1")} variant="primary" size="lg" className="w-full">
          Go to sign in
        </ButtonLink>
      </div>
    );
  }

  if (req.step === "email") {
    return (
      <form action={reqAction} className="space-y-5">
        <div aria-live="polite">{req.error && <Alert tone="danger">{req.error}</Alert>}</div>
        <Field label="Email" htmlFor="fp-email" hint="We will email you a code to reset your password.">
          <Input id="fp-email" name="email" type="email" autoComplete="email" required maxLength={254} />
        </Field>
        <Button type="submit" size="lg" loading={reqPending} className="w-full">
          {reqPending ? "Sending…" : "Send reset code"}
        </Button>
        <p className="text-center text-sm text-muted">
          <Link href={backToSignIn(portal)} className="font-medium text-accent hover:underline">
            Back to sign in
          </Link>
        </p>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <form action={resAction} className="space-y-5">
        <input type="hidden" name="email" value={req.email} />
        <input type="hidden" name="code" value={code} />
        <p className="text-sm text-muted">{req.notice ?? "Enter the code we emailed you and choose a new password."}</p>
        <div aria-live="polite">{(res.error || req.error) && <Alert tone="danger">{res.error ?? req.error}</Alert>}</div>
        <OtpInput value={code} onChange={setCode} disabled={resPending} invalid={!!res.error} />
        <Field label="New password" htmlFor="fp-pw">
          <PasswordInput id="fp-pw" name="password" autoComplete="new-password" minLength={minPasswordLength} onValue={setPw} />
          <StrengthMeter password={pw} minLength={minPasswordLength} />
        </Field>
        <Field label="Confirm new password" htmlFor="fp-confirm">
          <PasswordInput id="fp-confirm" name="confirm" autoComplete="new-password" minLength={minPasswordLength} />
        </Field>
        <Button type="submit" size="lg" loading={resPending} disabled={code.length !== 6} className="w-full">
          {resPending ? "Updating…" : "Update password"}
        </Button>
      </form>
      <form action={reqAction} className="text-center text-sm text-muted">
        <input type="hidden" name="email" value={req.email} />
        <button
          type="submit"
          disabled={left > 0 || reqPending}
          className="font-medium text-accent hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
        >
          {left > 0 ? `Resend code in ${left}s` : "Resend code"}
        </button>
      </form>
    </div>
  );
}
