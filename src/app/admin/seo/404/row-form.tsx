"use client";

import { useActionState } from "react";
import { Button, Input } from "@/components/ui";
import { createRedirectFromNotFound } from "./actions";

/** Inline "send this 404 somewhere" form. Target is prefilled with the closest matching product/collection URL. */
export function RedirectRow({ path, suggestion }: { path: string; suggestion: string }) {
  const [state, action, pending] = useActionState(createRedirectFromNotFound, undefined);
  const err = state?.fieldErrors?.toPath ?? state?.fieldErrors?.fromPath ?? state?.error;
  return (
    <form action={action} className="flex min-w-72 flex-col gap-1">
      <input type="hidden" name="fromPath" value={path} />
      <input type="hidden" name="code" value="301" />
      <div className="flex gap-2">
        <Input name="toPath" defaultValue={suggestion} placeholder="/target-path" aria-label={`Redirect target for ${path}`} aria-invalid={err ? true : undefined} className="h-8 text-xs" />
        <Button type="submit" size="sm" loading={pending}>
          Create redirect
        </Button>
      </div>
      {err ? <p role="alert" className="text-xs text-danger">{err}</p> : suggestion ? <p className="text-xs text-muted">Suggested from a similar URL</p> : null}
    </form>
  );
}
