"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Switch } from "@/components/ui";
import { FormMsg } from "@/components/ui/content";
import { DomainChips } from "@/components/admin/settings/DomainChips";
import type { AuthMethodSettings } from "@/lib/auth/settings-types";
import { saveAuthSettings } from "./actions";

type Props = { initial: AuthMethodSettings; mailConfigured: boolean; googleConfigured: boolean; metaConfigured: boolean };

function Row({ label, hint, cust, staff }: { label: string; hint: string; cust: ReactNode; staff: ReactNode }) {
  return (
    <tr className="border-t border-border">
      <th scope="row" className="px-5 py-3 text-left align-top font-medium text-text">
        {label}
        <span className="block text-[12px] font-normal text-muted">{hint}</span>
      </th>
      <td className="px-5 py-3 text-center align-middle">{cust}</td>
      <td className="px-5 py-3 text-center align-middle">{staff}</td>
    </tr>
  );
}

export default function AuthSettingsForm({ initial, mailConfigured, googleConfigured, metaConfigured }: Props) {
  const [state, action, pending] = useActionState(saveAuthSettings, undefined);
  const [c, setC] = useState(initial.customerMethods);
  const [s, setS] = useState({ emailOtp: initial.staffMethods.emailOtp, google: initial.staffMethods.google, meta: initial.staffMethods.meta });
  const [verify, setVerify] = useState(initial.requireEmailVerification);
  const err = (k: string) => state?.fieldErrors?.[k];

  const warnings: string[] = [];
  if ((c.emailOtp || s.emailOtp || verify) && !mailConfigured) {
    warnings.push("Email codes (or email verification) are enabled but no email provider is active. Codes cannot be delivered: configure one under Email.");
  }
  if ((c.google || s.google) && !googleConfigured) warnings.push("Google sign-in is enabled but Google credentials are not configured below.");
  if ((c.meta || s.meta) && !metaConfigured) warnings.push("Meta sign-in is enabled but Meta app credentials are not configured below.");

  return (
    <form action={action} className="space-y-6">
      {warnings.length > 0 && (
        <Alert tone="warning" title="Check your configuration">
          <ul className="list-disc space-y-1 pl-5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      <Card>
        <CardHeader title="Sign-in methods" description="Choose how customers (storefront) and staff (admin) can sign in." />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-muted/60 text-[12px] uppercase tracking-wide text-muted">
                <th className="px-5 py-2 text-left font-medium">Method</th>
                <th className="px-5 py-2 text-center font-medium">Customers</th>
                <th className="px-5 py-2 text-center font-medium">Staff</th>
              </tr>
            </thead>
            <tbody>
              <Row
                label="Password"
                hint="Email and password."
                cust={<Switch name="cust.password" checked={c.password} onChange={(e) => setC({ ...c, password: e.target.checked })} aria-label="Customers: password" />}
                staff={<span className="text-[12px] text-muted">Always on (break-glass)</span>}
              />
              <Row
                label="Email code"
                hint="One-time 6-digit code sent by email."
                cust={<Switch name="cust.emailOtp" checked={c.emailOtp} onChange={(e) => setC({ ...c, emailOtp: e.target.checked })} aria-label="Customers: email code" />}
                staff={<Switch name="staff.emailOtp" checked={s.emailOtp} onChange={(e) => setS({ ...s, emailOtp: e.target.checked })} aria-label="Staff: email code" />}
              />
              <Row
                label="Google"
                hint="Continue with Google."
                cust={<Switch name="cust.google" checked={c.google} onChange={(e) => setC({ ...c, google: e.target.checked })} aria-label="Customers: Google" />}
                staff={<Switch name="staff.google" checked={s.google} onChange={(e) => setS({ ...s, google: e.target.checked })} aria-label="Staff: Google" />}
              />
              <Row
                label="Meta"
                hint="Continue with Facebook."
                cust={<Switch name="cust.meta" checked={c.meta} onChange={(e) => setC({ ...c, meta: e.target.checked })} aria-label="Customers: Meta" />}
                staff={<Switch name="staff.meta" checked={s.meta} onChange={(e) => setS({ ...s, meta: e.target.checked })} aria-label="Staff: Meta" />}
              />
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader title="Accounts and security" />
        <CardBody className="space-y-5">
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <Switch name="allowCustomerSignup" defaultChecked={initial.allowCustomerSignup} label="Allow customers to create accounts" />
            <Switch name="requireEmailVerification" checked={verify} onChange={(e) => setVerify(e.target.checked)} label="Require email verification before first login" />
          </div>
          <Field
            label="Staff email domain allowlist"
            hint="Applies to staff Google, Meta and email-code sign-in. Leave empty to allow any email that already has a staff account."
            error={err("domains")}
          >
            <DomainChips name="domains" initial={initial.allowedStaffEmailDomains} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email code expiry (minutes)" htmlFor="otpTtlMinutes" hint="5 to 30." error={err("otpTtlMinutes")}>
              <Input id="otpTtlMinutes" name="otpTtlMinutes" type="number" min={5} max={30} defaultValue={initial.otpTtlMinutes} aria-invalid={err("otpTtlMinutes") ? true : undefined} />
            </Field>
            <Field label="Minimum password length" htmlFor="minPasswordLength" hint="8 to 64. Applies to new and changed passwords." error={err("minPasswordLength")}>
              <Input id="minPasswordLength" name="minPasswordLength" type="number" min={8} max={64} defaultValue={initial.minPasswordLength} aria-invalid={err("minPasswordLength") ? true : undefined} />
            </Field>
          </div>
        </CardBody>
        <div className="flex flex-wrap items-center gap-3 border-t border-border bg-surface-muted/50 px-5 py-3">
          <Button type="submit" size="sm" loading={pending}>
            {pending ? "Saving..." : "Save sign-in settings"}
          </Button>
          {state?.ok && <span className="text-[13px] font-medium text-success">Saved</span>}
          {state?.error && (
            <div className="min-w-0 flex-1">
              <FormMsg error={state.error} />
            </div>
          )}
        </div>
      </Card>
    </form>
  );
}
