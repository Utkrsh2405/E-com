"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Checkbox, Field, Input, Select, cn } from "@/components/ui";
import { passwordStrength, validatePasswordPolicy } from "@/lib/auth/password";
import { COUNTRIES } from "@/lib/setup/countries";
import { finishSetup, unlockSetup, type FinishState, type UnlockState } from "./actions";

const STEPS = ["Unlock", "Admin account", "Your store"] as const;
const METER = ["bg-border-strong", "bg-danger", "bg-warning", "bg-success", "bg-success"];

export function SetupWizard({ requireToken, warnNoToken, unlocked, minLength }: { requireToken: boolean; warnNoToken: boolean; unlocked: boolean; minLength: number }) {
  const [unlock, unlockAction, unlocking] = useActionState<UnlockState, FormData>(unlockSetup, {});
  const [fin, finAction, finishing] = useActionState<FinishState, FormData>(finishSetup, {});
  const [step, setStep] = useState<0 | 1 | 2>(unlocked ? 1 : 0);
  const [v, setV] = useState({ name: "", email: "", password: "", confirm: "", storeName: "", supportEmail: "", country: "IN", loadSamples: true });
  const [stepError, setStepError] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  // Adjust state when an action result arrives (render-time update, no effect needed).
  const [seen, setSeen] = useState<{ u: UnlockState; f: FinishState }>({ u: unlock, f: fin });
  if (seen.u !== unlock || seen.f !== fin) {
    setSeen({ u: unlock, f: fin });
    if (seen.u !== unlock && unlock.ok) setStep(1);
    if (seen.f !== fin && ["name", "email", "password", "confirm"].some((k) => fin.fields?.[k])) setStep(1);
  }

  const strength = passwordStrength(v.password, minLength);
  const country = COUNTRIES.find((c) => c.code === v.country) ?? COUNTRIES[0];
  const err = (k: string) => stepError[k] ?? fin.fields?.[k];

  function nextFromAdmin() {
    const e: Record<string, string> = {};
    if (!v.name.trim()) e.name = "Enter your name";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) e.email = "Enter a valid email";
    const pw = validatePasswordPolicy(v.password, minLength);
    if (pw) e.password = pw;
    if (v.password !== v.confirm) e.confirm = "Passwords do not match";
    setStepError(e);
    if (!Object.keys(e).length) setStep(2);
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-6 shadow-sm">
      <ol className="mb-6 flex items-center gap-2 text-[13px]" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-1 items-center gap-2" aria-current={i === step ? "step" : undefined}>
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i <= step ? "bg-accent text-accent-foreground" : "bg-surface-muted text-muted")}>{i + 1}</span>
            <span className={cn("truncate", i === step ? "font-medium text-text" : "text-muted")}>{label}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <form action={unlockAction} className="space-y-4">
          <div>
            <h1 className="text-xl font-semibold text-text">Welcome. Let us set up your store.</h1>
            <p className="mt-1 text-sm text-muted">
              {requireToken ? "Enter the SETUP_TOKEN you added in your hosting environment variables to prove you are the owner." : "No setup token is configured, so this step is open."}
            </p>
          </div>
          {warnNoToken && (
            <Alert tone="warning" title="Development mode">
              SETUP_TOKEN is not set. That is fine on your own computer, but in production setup is refused until you set one.
            </Alert>
          )}
          {requireToken && (
            <Field label="Setup token" htmlFor="token" required>
              <Input id="token" name="token" type="password" autoComplete="off" required maxLength={500} aria-invalid={!!unlock.error} />
            </Field>
          )}
          {unlock.error && <Alert tone="danger">{unlock.error}</Alert>}
          <Button type="submit" loading={unlocking} className="w-full">{requireToken ? "Unlock setup" : "Start setup"}</Button>
        </form>
      )}

      {step > 0 && (
        <form action={finAction} onSubmit={(e) => { if (step !== 2) e.preventDefault(); }} className="space-y-4" noValidate>
          <div hidden={step !== 1} className="space-y-4">
            <div>
              <h1 className="text-xl font-semibold text-text">Create your admin account</h1>
              <p className="mt-1 text-sm text-muted">This account has full control of the store.</p>
            </div>
            <Field label="Your name" htmlFor="name" error={err("name")} required>
              <Input id="name" name="name" autoComplete="name" value={v.name} onChange={set("name")} maxLength={100} aria-invalid={!!err("name")} />
            </Field>
            <Field label="Email" htmlFor="email" error={err("email")} required>
              <Input id="email" name="email" type="email" autoComplete="email" value={v.email} onChange={set("email")} maxLength={254} aria-invalid={!!err("email")} />
            </Field>
            <Field label="Password" htmlFor="password" error={err("password")} hint={`At least ${minLength} characters, with letters and numbers.`} required>
              <Input id="password" name="password" type="password" autoComplete="new-password" value={v.password} onChange={set("password")} maxLength={128} aria-invalid={!!err("password")} />
              <div className="mt-2 flex items-center gap-2" aria-live="polite">
                <div className="flex flex-1 gap-1" aria-hidden="true">
                  {[1, 2, 3, 4].map((n) => (
                    <span key={n} className={cn("h-1.5 flex-1 rounded-full", strength.score >= n ? METER[strength.score] : "bg-border-strong")} />
                  ))}
                </div>
                <span className="w-24 text-right text-[13px] text-muted">{strength.label}</span>
              </div>
            </Field>
            <Field label="Confirm password" htmlFor="confirm" error={err("confirm")} required>
              <Input id="confirm" name="confirm" type="password" autoComplete="new-password" value={v.confirm} onChange={set("confirm")} maxLength={128} aria-invalid={!!err("confirm")} />
            </Field>
            <Button type="button" onClick={nextFromAdmin} className="w-full">Continue</Button>
          </div>

          <div hidden={step !== 2} className="space-y-4">
            <div>
              <h1 className="text-xl font-semibold text-text">Your store</h1>
              <p className="mt-1 text-sm text-muted">You can change all of this later in Settings.</p>
            </div>
            <Field label="Store name" htmlFor="storeName" error={err("storeName")} required>
              <Input id="storeName" name="storeName" value={v.storeName} onChange={set("storeName")} maxLength={120} aria-invalid={!!err("storeName")} />
            </Field>
            <Field label="Support email" htmlFor="supportEmail" error={err("supportEmail")} hint="Optional. Shown to customers.">
              <Input id="supportEmail" name="supportEmail" type="email" value={v.supportEmail} onChange={set("supportEmail")} maxLength={254} aria-invalid={!!err("supportEmail")} />
            </Field>
            <Field label="Country" htmlFor="country" hint={`Your main market will sell in ${country.currency}.`}>
              <Select id="country" name="country" value={v.country} onChange={set("country")}>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>
                ))}
              </Select>
            </Field>
            <Checkbox name="loadSamples" checked={v.loadSamples} onChange={(e) => setV((s) => ({ ...s, loadSamples: e.target.checked }))} label="Load sample defaults (a shipping zone with rates, and GST 18% for India)" />
            {fin.error && <Alert tone="danger">{fin.error}</Alert>}
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>Back</Button>
              <Button
                type="submit"
                loading={finishing}
                className="flex-1"
                onClick={(e) => {
                  if (!v.storeName.trim()) {
                    e.preventDefault();
                    setStepError({ storeName: "Enter your store name" });
                  } else setStepError({});
                }}
              >
                Finish and open admin
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
