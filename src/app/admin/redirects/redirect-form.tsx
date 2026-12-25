"use client";

import { useActionState, useState } from "react";
import { Button, ButtonLink, Field, Input, Select } from "@/components/ui";
import { FormMsg } from "@/components/ui/content";
import { saveRedirect } from "@/lib/seo/actions";

export default function RedirectForm({
  initial,
}: {
  initial?: { id?: string; fromPath: string; toPath: string; code: number };
}) {
  const [state, action, pending] = useActionState(saveRedirect, undefined);
  // Controlled so React 19's post-action form reset doesn't wipe input on validation errors
  const [f, setF] = useState({
    fromPath: initial?.fromPath ?? "",
    toPath: initial?.toPath ?? "",
    code: String(initial?.code ?? 301),
  });
  const bind = (k: keyof typeof f) => ({
    name: k,
    value: f[k],
    onChange: (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value })),
  });
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_200px]">
        <Field label="From path" htmlFor="rd-from" error={fe.fromPath} required>
          <Input id="rd-from" {...bind("fromPath")} placeholder="/old-path" className="font-mono" required aria-invalid={fe.fromPath ? true : undefined} />
        </Field>
        <Field label="To" htmlFor="rd-to" error={fe.toPath} required>
          <Input id="rd-to" {...bind("toPath")} placeholder="/new-path or https://..." className="font-mono" required aria-invalid={fe.toPath ? true : undefined} />
        </Field>
        <Field label="Type" htmlFor="rd-code">
          <Select id="rd-code" {...bind("code")}>
            <option value="301">301 permanent</option>
            <option value="302">302 temporary</option>
          </Select>
        </Field>
      </div>
      {state?.error && !Object.keys(fe).length && <FormMsg error={state.error} />}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>{initial?.id ? "Update" : "Add redirect"}</Button>
        {initial?.id && <ButtonLink href="/admin/redirects" variant="ghost">Cancel</ButtonLink>}
      </div>
    </form>
  );
}
