"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signup, type SignupState } from "./actions";
import { Alert, Button, Field, Input } from "@/components/ui";
import { PasswordInput, StrengthMeter } from "@/app/login/_components/fields";

export function SignupForm({ minPasswordLength, next }: { minPasswordLength: number; next?: string }) {
  const [state, action, pending] = useActionState<SignupState, FormData>(signup, {});
  const [pw, setPw] = useState("");
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      <div aria-live="polite">{state.error && <Alert tone="danger">{state.error}</Alert>}</div>
      <Field label="Full name" htmlFor="name" error={fe.name}>
        <Input id="name" name="name" autoComplete="name" required maxLength={100} aria-invalid={!!fe.name || undefined} />
      </Field>
      <Field label="Email" htmlFor="email" error={fe.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required maxLength={254} aria-invalid={!!fe.email || undefined} />
      </Field>
      <Field label="Password" htmlFor="password" error={fe.password}>
        <PasswordInput id="password" name="password" autoComplete="new-password" minLength={minPasswordLength} onValue={setPw} invalid={!!fe.password} />
        <StrengthMeter password={pw} minLength={minPasswordLength} />
      </Field>
      <Button type="submit" size="lg" loading={pending} className="w-full">
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-xs text-muted">
        Already have an account?{" "}
        <Link href="/account/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
