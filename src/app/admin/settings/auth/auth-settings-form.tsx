"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Switch } from "@/components/ui";
import { FormMsg } from "@/components/ui/content";
import { DomainChips } from "@/components/admin/settings/DomainChips";
import type { AuthMethodSettings } from "@/lib/auth/settings-types";
import { visibilityReason, type Visibility } from "@/lib/auth/visibility";
import { LoginPreview } from "@/components/auth/login-preview";
import { saveAuthSettings } from "./actions";

type ProviderStatus = { credentialsSaved: boolean; providerActive: boolean };
type Props = { initial: AuthMethodSettings; mailConfigured: boolean; google: ProviderStatus; meta: ProviderStatus };

function Line({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-border px-5 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-text">{label}</p>
        {hint}
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  );
}

const toneCls = { success: "text-success", danger: "text-danger", warning: "text-warning", muted: "text-muted" } as const;
function Status({ v }: { v: Visibility }) {
  return (
    <span className={`mt-0.5 block text-[12px] ${toneCls[v.tone]}`} role="status">
      {v.text}
    </span>
  );
}

export default function AuthSettingsForm({ initial, mailConfigured, google, meta }: Props) {
  const [state, action, pending] = useActionState(saveAuthSettings, undefined);
  const [c, setC] = useState(initial.customerMethods);
  const [signup, setSignup] = useState(initial.allowCustomerSignup);
  const [s, setS] = useState({ emailOtp: initial.staffMethods.emailOtp, google: initial.staffMethods.google, meta: initial.staffMethods.meta });
  const [verify, setVerify] = useState(initial.requireEmailVerification);
  const err = (k: string) => state?.fieldErrors?.[k];

  const vis = (st: ProviderStatus, on: boolean, portal: "customer" | "staff") => visibilityReason({ ...st, methodOn: on, portal, mailConfigured });
  const cg = vis(google, c.google, "customer");
  const cm = vis(meta, c.meta, "customer");
  const sg = vis(google, s.google, "staff");
  const sm = vis(meta, s.meta, "staff");
  const otp = (on: boolean, portal: "customer" | "staff") =>
    visibilityReason({ ...google, methodOn: on, portal, mailConfigured, method: "emailOtp" });
  const cOtp = otp(c.emailOtp, "customer");
  const sOtp = otp(s.emailOtp, "staff");

  // One-click hint: credentials are saved and active but the customer switch is still off.
  const quick = (st: ProviderStatus, on: boolean, key: "google" | "meta") =>
    st.credentialsSaved && st.providerActive && !on ? (
      <button type="submit" name="quick" value={key} className="mt-1 block text-[12px] font-medium text-accent underline">
        Show the button on /login
      </button>
    ) : null;

  const warnings: string[] = [];
  if ((c.emailOtp || s.emailOtp || verify) && !mailConfigured) {
    warnings.push("Email codes (or email verification) are enabled but no email provider is active. Codes cannot be delivered: configure one under Email.");
  }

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

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Customer sign-in (/login and /signup)" description="What shoppers see. Each Google/Facebook switch is the one switch for its button." />
            <Line label="Allow new customers to sign up" hint={<span className="block text-[12px] text-muted">Shows the sign-up link and lets new people register.</span>}>
              <Switch name="allowCustomerSignup" checked={signup} onChange={(e) => setSignup(e.target.checked)} aria-label="Allow new customers to sign up" />
            </Line>
            <Line label="Email + password">
              <Switch name="cust.password" checked={c.password} onChange={(e) => setC({ ...c, password: e.target.checked })} aria-label="Customers: email and password" />
            </Line>
            <Line label="Email one-time code" hint={<Status v={cOtp} />}>
              <Switch name="cust.emailOtp" checked={c.emailOtp} onChange={(e) => setC({ ...c, emailOtp: e.target.checked })} aria-label="Customers: email one-time code" />
            </Line>
            <Line
              label="Show Continue with Google button"
              hint={
                <>
                  <Status v={cg} />
                  {quick(google, c.google, "google")}
                </>
              }
            >
              <Switch name="cust.google" checked={c.google} onChange={(e) => setC({ ...c, google: e.target.checked })} aria-label="Show Continue with Google button for customers" />
            </Line>
            <Line
              label="Show Continue with Facebook button"
              hint={
                <>
                  <Status v={cm} />
                  {quick(meta, c.meta, "meta")}
                </>
              }
            >
              <Switch name="cust.meta" checked={c.meta} onChange={(e) => setC({ ...c, meta: e.target.checked })} aria-label="Show Continue with Facebook button for customers" />
            </Line>
          </Card>

          <Card>
            <CardHeader title="Staff sign-in (/admin-login)" description="Admins and team members. Staff accounts are never created by social sign-in." />
            <Line label="Email + password" hint={<span className="block text-[12px] text-muted">Always on so you can never lock yourself out.</span>}>
              <Switch checked disabled readOnly aria-label="Staff: email and password (always on)" />
            </Line>
            <Line label="Email one-time code" hint={<Status v={sOtp} />}>
              <Switch name="staff.emailOtp" checked={s.emailOtp} onChange={(e) => setS({ ...s, emailOtp: e.target.checked })} aria-label="Staff: email one-time code" />
            </Line>
            <Line label="Show Continue with Google" hint={<Status v={sg} />}>
              <Switch name="staff.google" checked={s.google} onChange={(e) => setS({ ...s, google: e.target.checked })} aria-label="Staff: Continue with Google" />
            </Line>
            <Line label="Show Continue with Facebook" hint={<Status v={sm} />}>
              <Switch name="staff.meta" checked={s.meta} onChange={(e) => setS({ ...s, meta: e.target.checked })} aria-label="Staff: Continue with Facebook" />
            </Line>
          </Card>
        </div>

        <div className="lg:sticky lg:top-4">
          <p className="mb-2 text-[12px] font-medium uppercase tracking-wide text-muted">Customer login preview</p>
          <LoginPreview state={{ password: c.password, emailOtp: cOtp.visible, googleVisible: cg.visible, metaVisible: cm.visible, signup }} />
          <p className="mt-2 text-center text-[12px] text-muted">Updates as you flip the switches. Save to publish.</p>
        </div>
      </div>

      <Card>
        <CardHeader title="Accounts and security" />
        <CardBody className="space-y-5">
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <Switch name="requireEmailVerification" checked={verify} onChange={(e) => setVerify(e.target.checked)} label="Require email verification before first login" />
          </div>
          <Field
            label="Staff email domain allowlist"
            hint="Applies to staff Google, Meta and email-code sign-in. Leave empty to allow any email that already has a staff account."
            error={err("domains")}
          >
            <DomainChips name="domains" initial={initial.allowedStaffEmailDomains} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
