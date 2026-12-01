"use client";

import { useActionState, useState } from "react";
import { confirmVerification, requestVerification, type VerifyRequestState, type VerifyState } from "./actions";
import { Alert, Button, ButtonLink, Field, Input } from "@/components/ui";
import { OtpInput, useCountdown } from "@/app/login/_components/fields";

/** `pendingEmail` skips the email step when the user has just signed up (carried in an httpOnly cookie). */
export function VerifyForm({ pendingEmail }: { pendingEmail?: string }) {
  const [req, reqAction, reqPending] = useActionState<VerifyRequestState, FormData>(
    requestVerification,
    pendingEmail ? { step: "code", email: pendingEmail, notice: "Enter the 6-digit code we emailed you." } : { step: "email" },
  );
  const [res, resAction, resPending] = useActionState<VerifyState, FormData>(confirmVerification, {});
  const [code, setCode] = useState("");
  const left = useCountdown(req.sentAt);

  if (res.done) {
    return (
      <div className="space-y-5">
        <Alert tone="success">Your email is verified. You can sign in now.</Alert>
        <ButtonLink href="/account/login?verified=1" variant="primary" size="lg" className="w-full">
          Go to sign in
        </ButtonLink>
      </div>
    );
  }

  if (req.step === "email") {
    return (
      <form action={reqAction} className="space-y-5">
        <div aria-live="polite">{req.error && <Alert tone="danger">{req.error}</Alert>}</div>
        <Field label="Email" htmlFor="ve-email">
          <Input id="ve-email" name="email" type="email" autoComplete="email" required maxLength={254} />
        </Field>
        <Button type="submit" size="lg" loading={reqPending} className="w-full">
          {reqPending ? "Sending…" : "Send verification code"}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <form action={resAction} className="space-y-5">
        <input type="hidden" name="email" value={req.email} />
        <input type="hidden" name="code" value={code} />
        <p className="text-sm text-muted">{req.notice}</p>
        <div aria-live="polite">{(res.error || req.error) && <Alert tone="danger">{res.error ?? req.error}</Alert>}</div>
        <OtpInput value={code} onChange={setCode} disabled={resPending} invalid={!!res.error} />
        <Button type="submit" size="lg" loading={resPending} disabled={code.length !== 6} className="w-full">
          {resPending ? "Verifying…" : "Verify email"}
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
