"use client";

import { useActionState, useState } from "react";
import { Alert, Button, ButtonLink, Checkbox, Field, Input, Select } from "@/components/ui";
import { inviteUser } from "@/lib/users/admin-actions";

type RoleOpt = { id: string; name: string; description: string | null };

export function InviteForm({ roles, defaultRoleId }: { roles: RoleOpt[]; defaultRoleId: string }) {
  const [state, action, pending] = useActionState(inviteUser, undefined);
  const [mode, setMode] = useState<"invite" | "temp">("invite");
  const [copied, setCopied] = useState(false);

  if (state?.ok) {
    return (
      <div className="space-y-4">
        <Alert tone="success">{state.message}</Alert>
        {state.secret && (
          <div className="rounded-lg border border-border bg-surface-muted p-4">
            <p className="text-sm font-medium text-text">Temporary password (shown only once)</p>
            <code className="mt-2 block select-all break-all rounded bg-surface p-3 font-mono text-sm">{state.secret}</code>
            <div className="mt-3 flex items-center gap-3">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigator.clipboard?.writeText(state.secret ?? "").then(() => setCopied(true)).catch(() => {})}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
              <p className="text-xs text-muted">Send it over a secure channel and ask the user to change it right after signing in. It cannot be shown again.</p>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <ButtonLink href="/admin/users" variant="secondary">Back to users</ButtonLink>
          <ButtonLink href="/admin/users/new" variant="ghost">Invite another</ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="iv-name" required error={state?.fieldErrors?.name}>
          <Input id="iv-name" name="name" required maxLength={80} autoComplete="off" />
        </Field>
        <Field label="Email" htmlFor="iv-email" required error={state?.fieldErrors?.email}>
          <Input id="iv-email" name="email" type="email" required maxLength={254} autoComplete="off" />
        </Field>
      </div>
      <Field label="Primary role" htmlFor="iv-role" required hint="Drives the user's main identity. Add more roles below to combine permissions.">
        <Select id="iv-role" name="primaryRoleId" defaultValue={defaultRoleId} required>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </Select>
      </Field>
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium text-text">Additional roles</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {roles.map((r) => (
            <Checkbox key={r.id} name="extraRoleIds" value={r.id} label={r.name} />
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">You can only assign roles whose permissions you hold yourself.</p>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-[13px] font-medium text-text">How should they get access?</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="mode" value="invite" checked={mode === "invite"} onChange={() => setMode("invite")} className="mt-1 accent-[var(--accent)]" />
          <span>
            <span className="font-medium">Send an invite email</span>
            <span className="block text-xs text-muted">They receive a one-time code and set their own password. Requires an email provider.</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="mode" value="temp" checked={mode === "temp"} onChange={() => setMode("temp")} className="mt-1 accent-[var(--accent)]" />
          <span>
            <span className="font-medium">Generate a temporary password</span>
            <span className="block text-xs text-muted">Shown once on the next screen. The user is prompted to change it after signing in.</span>
          </span>
        </label>
      </fieldset>
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>{mode === "invite" ? "Send invite" : "Create user"}</Button>
        <ButtonLink href="/admin/users" variant="ghost">Cancel</ButtonLink>
      </div>
    </form>
  );
}
