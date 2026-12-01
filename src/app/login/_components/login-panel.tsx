"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { login, requestLoginCode, verifyLoginCode, type CodeState, type LoginState } from "../actions";
import { Alert, Button, Field, Input, cn } from "@/components/ui";
import { portalQuery } from "@/lib/auth/portal";
import { OtpInput, PasswordInput, useCountdown } from "./fields";

type Props = { portal: "staff" | "customer"; password: boolean; emailOtp: boolean; next?: string };

export function LoginPanel({ portal, password, emailOtp, next }: Props) {
  const [tab, setTab] = useState<"password" | "code">(password ? "password" : "code");
  const both = password && emailOtp;
  return (
    <div>
      {both && (
        <div role="tablist" aria-label="Sign-in method" className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-surface-muted p-1">
          {(["password", "code"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "h-9 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                tab === t ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
              )}
            >
              {t === "password" ? "Password" : "Email code"}
            </button>
          ))}
        </div>
      )}
      {password && tab === "password" && <PasswordForm portal={portal} next={next} />}
      {emailOtp && tab === "code" && <CodeForm portal={portal} next={next} />}
    </div>
  );
}

function PasswordForm({ portal, next }: { portal: "staff" | "customer"; next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="portal" value={portal} />
      {next && <input type="hidden" name="next" value={next} />}
      <div aria-live="polite">
        {state.error && (
          <Alert tone="danger">
            {state.error}{" "}
            {state.needsVerification && (
              <Link href="/account/verify-email" className="font-medium underline">
                Verify email
              </Link>
            )}
          </Alert>
        )}
      </div>
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" required maxLength={254} placeholder={portal === "staff" ? "you@company.com" : "you@example.com"} />
      </Field>
      <Field label="Password" htmlFor="password">
        <PasswordInput id="password" name="password" autoComplete="current-password" />
      </Field>
      <div className="flex justify-end">
        <Link href={`/account/forgot-password${portalQuery(portal)}`} className="text-sm font-medium text-accent hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" size="lg" loading={pending} className="w-full">
        {pending ? "Signing in…" : portal === "staff" ? "Sign in to admin" : "Sign in"}
      </Button>
    </form>
  );
}

function CodeForm({ portal, next }: { portal: "staff" | "customer"; next?: string }) {
  const [req, reqAction, reqPending] = useActionState<CodeState, FormData>(requestLoginCode, { step: "email" });
  const [ver, verAction, verPending] = useActionState<LoginState, FormData>(verifyLoginCode, {});
  const [code, setCode] = useState("");
  const left = useCountdown(req.sentAt);

  if (req.step === "email") {
    return (
      <form action={reqAction} className="space-y-5">
        <input type="hidden" name="portal" value={portal} />
        <div aria-live="polite">{req.error && <Alert tone="danger">{req.error}</Alert>}</div>
        <Field label="Email" htmlFor="otp-email" hint="We will email you a 6-digit sign-in code.">
          <Input id="otp-email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder={portal === "staff" ? "you@company.com" : "you@example.com"} />
        </Field>
        <Button type="submit" size="lg" loading={reqPending} className="w-full">
          {reqPending ? "Sending…" : "Email me a code"}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <form action={verAction} className="space-y-5">
        <input type="hidden" name="portal" value={portal} />
        <input type="hidden" name="email" value={req.email} />
        <input type="hidden" name="code" value={code} />
        {next && <input type="hidden" name="next" value={next} />}
        <p className="text-sm text-muted">{req.notice ?? "Enter the 6-digit code we emailed you."}</p>
        <div aria-live="polite">
          {(ver.error || req.error) && <Alert tone="danger">{ver.error ?? req.error}</Alert>}
        </div>
        <OtpInput value={code} onChange={setCode} disabled={verPending} invalid={!!ver.error} />
        <Button type="submit" size="lg" loading={verPending} disabled={code.length !== 6} className="w-full">
          {verPending ? "Verifying…" : "Verify and sign in"}
        </Button>
      </form>
      <form action={reqAction} className="text-center text-sm text-muted">
        <input type="hidden" name="portal" value={portal} />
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
