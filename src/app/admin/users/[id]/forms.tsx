"use client";

import { useActionState, useState } from "react";
import { Button, Checkbox, Field, Input, Select } from "@/components/ui";
import { Feedback } from "@/components/account/Feedback";
import {
  deleteUser, forceSignOut, removeUserAvatar, sendResetCode, setUserActive, unlinkSocialAccount,
  updateUserDetails, updateUserRoles,
} from "@/lib/users/admin-actions";

export function UserDetailsForm({ id, name, email }: { id: string; name: string; email: string }) {
  const [state, action, pending] = useActionState(updateUserDetails, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="ud-name" required error={state?.fieldErrors?.name}>
          <Input id="ud-name" name="name" defaultValue={name} required maxLength={80} />
        </Field>
        <Field label="Email" htmlFor="ud-email" required error={state?.fieldErrors?.email} hint="Changing it signs the user out and requires re-verification.">
          <Input id="ud-email" name="email" type="email" defaultValue={email} required maxLength={254} />
        </Field>
      </div>
      <Feedback state={state} />
      <Button type="submit" loading={pending}>Save details</Button>
    </form>
  );
}

type RoleOpt = { id: string; name: string; assignable: boolean };

export function UserRolesForm({
  id, primaryRoleId, extraRoleIds, roles, locked,
}: { id: string; primaryRoleId: string; extraRoleIds: string[]; roles: RoleOpt[]; locked?: string }) {
  const [state, action, pending] = useActionState(updateUserRoles, undefined);
  const [primary, setPrimary] = useState(primaryRoleId);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Field label="Primary role" htmlFor="ur-primary">
        <Select id="ur-primary" name="primaryRoleId" value={primary} onChange={(e) => setPrimary(e.target.value)} disabled={!!locked}>
          {roles.map((r) => (
            <option key={r.id} value={r.id} disabled={!r.assignable && r.id !== primaryRoleId}>{r.name}</option>
          ))}
        </Select>
      </Field>
      <fieldset disabled={!!locked}>
        <legend className="mb-2 text-[13px] font-medium text-text">Additional roles</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {roles.filter((r) => r.id !== primary).map((r) => (
            <Checkbox key={r.id} name="extraRoleIds" value={r.id} label={r.name} defaultChecked={extraRoleIds.includes(r.id)} disabled={!r.assignable} />
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-muted">{locked ?? "Permissions are the union of all roles. Changes take effect within about a minute."}</p>
      <Feedback state={state} />
      {!locked && <Button type="submit" loading={pending}>Save roles</Button>}
    </form>
  );
}

type Kind = "activate" | "deactivate" | "signout" | "reset" | "avatar";
const KINDS = {
  activate: { fn: setUserActive, extra: { active: "1" }, label: "Activate user", variant: "secondary" },
  deactivate: { fn: setUserActive, extra: { active: "0" }, label: "Deactivate user", variant: "danger" },
  signout: { fn: forceSignOut, extra: {}, label: "Force sign-out everywhere", variant: "secondary" },
  reset: { fn: sendResetCode, extra: {}, label: "Send password reset code", variant: "secondary" },
  avatar: { fn: removeUserAvatar, extra: {}, label: "Remove photo", variant: "ghost" },
} as const;

export function UserActionButton({ id, kind, disabled }: { id: string; kind: Kind; disabled?: boolean }) {
  const k = KINDS[kind];
  const [state, action, pending] = useActionState(k.fn, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {Object.entries(k.extra).map(([n, v]) => (
        <input key={n} type="hidden" name={n} value={v} />
      ))}
      <Button type="submit" variant={k.variant} size="sm" loading={pending} disabled={disabled}>{k.label}</Button>
      <Feedback state={state} />
    </form>
  );
}

export function UnlinkButton({ accountId }: { accountId: string }) {
  const [state, action, pending] = useActionState(unlinkSocialAccount, undefined);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="accountId" value={accountId} />
      <Button type="submit" size="sm" variant="secondary" loading={pending}>Unlink</Button>
      <Feedback state={state} />
    </form>
  );
}

export function DeleteUserForm({ id, email, disabled }: { id: string; email: string; disabled?: boolean }) {
  const [state, action, pending] = useActionState(deleteUser, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label={`Type ${email} to confirm`} htmlFor="du-confirm" hint="Only possible when the user has no orders or activity history; otherwise deactivate.">
        <Input id="du-confirm" name="confirm" autoComplete="off" disabled={disabled} />
      </Field>
      <Feedback state={state} />
      <Button type="submit" variant="danger" size="sm" loading={pending} disabled={disabled}>Delete user permanently</Button>
    </form>
  );
}
