"use client";

import { useActionState } from "react";
import { Button, ButtonLink, Checkbox, Field, Input, Textarea } from "@/components/ui";
import { Feedback } from "@/components/account/Feedback";
import { cloneRole, deleteRole, saveRole } from "@/lib/users/role-actions";

type Group = { id: string; label: string; keys: { key: string; label: string; grantable: boolean }[] };

export function RoleForm({
  id, name, description, selected, groups, readOnly,
}: { id?: string; name: string; description: string; selected: string[]; groups: Group[]; readOnly?: boolean }) {
  const [state, action, pending] = useActionState(saveRole, undefined);
  return (
    <form action={action} className="space-y-6">
      {id && <input type="hidden" name="id" value={id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Role name" htmlFor="rl-name" required error={state?.fieldErrors?.name}>
          <Input id="rl-name" name="name" defaultValue={name} required minLength={3} maxLength={40} disabled={readOnly} />
        </Field>
        <Field label="Description" htmlFor="rl-desc">
          <Textarea id="rl-desc" name="description" rows={1} defaultValue={description} maxLength={200} disabled={readOnly} />
        </Field>
      </div>
      <div className="space-y-4">
        {groups.map((g) => (
          <fieldset key={g.id} className="rounded-lg border border-border p-4">
            <legend className="px-1 text-[13px] font-semibold text-text">{g.label}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {g.keys.map((k) => (
                <Checkbox
                  key={k.key}
                  name="permissions"
                  value={k.key}
                  defaultChecked={selected.includes(k.key)}
                  disabled={readOnly || !k.grantable}
                  label={<span title={k.grantable ? undefined : "You cannot grant a permission you do not hold or a sensitive one"}>{k.label}</span>}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <Feedback state={state} />
      {!readOnly && (
        <div className="flex gap-2">
          <Button type="submit" loading={pending}>{id ? "Save role" : "Create role"}</Button>
          <ButtonLink href="/admin/roles" variant="ghost">Cancel</ButtonLink>
        </div>
      )}
    </form>
  );
}

export function CloneRoleButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(cloneRole, undefined);
  return (
    <form action={action} className="inline-flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="ghost" loading={pending}>Clone</Button>
      {state?.error && <span className="text-xs text-danger">{state.error}</span>}
    </form>
  );
}

export function DeleteRoleForm({ id, blockedReason }: { id: string; blockedReason?: string }) {
  const [state, action, pending] = useActionState(deleteRole, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <Feedback state={state} />
      {blockedReason && <p className="text-xs text-muted">{blockedReason}</p>}
      <Button type="submit" variant="danger" size="sm" loading={pending} disabled={!!blockedReason}>Delete role</Button>
    </form>
  );
}
