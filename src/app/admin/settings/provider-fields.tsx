"use client";

import { Badge, Button, Card, CardBody, Field, Input, Select, Switch } from "@/components/ui";
import { FormMsg } from "@/components/ui/content";
import type { ProviderView } from "./load";

type State = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> } | undefined;

/** Shared presentational card for a single integration provider. Form wiring stays in the caller. */
export function ProviderCardView({
  p,
  action,
  state,
  pending,
  includeCategory,
}: {
  p: ProviderView;
  action: (fd: FormData) => void;
  state: State;
  pending: boolean;
  includeCategory?: boolean;
}) {
  const err = (k: string) => state?.fieldErrors?.[k];
  const id = (k: string) => `${p.provider}-${k}`;
  const isAuth = p.category === "AUTH";
  // Social login cards have no switch of their own: saving complete credentials activates them and the
  // "Show button" switches in Sign-in & accounts control visibility.
  const configured = isAuth ? p.credentials.every((c) => !c.required || c.isSet) && p.settingFields.every((f) => !f.required || !!p.settings[f.key]) : p.credentials.some((c) => c.isSet);
  const connected = isAuth ? configured && p.isActive : p.isActive;
  return (
    <Card>
      <form action={action} className="flex h-full flex-col">
        {includeCategory && <input type="hidden" name="category" value={p.category} />}
        <input type="hidden" name="provider" value={p.provider} />
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold text-text">{p.label}</h2>
              <Badge tone={connected ? "success" : configured ? "warning" : "neutral"}>
                {isAuth ? (connected ? "Connected" : configured ? "Saved, press Save to activate" : "Not connected") : p.isActive ? "Active" : configured ? "Configured, off" : "Not connected"}
              </Badge>
            </div>
            <p className="mt-0.5 text-[13px] text-muted">{p.description}</p>
          </div>
          {!isAuth && <Switch name="isActive" defaultChecked={p.isActive} aria-label={`${p.label} active`} />}
        </div>
        <CardBody className="flex-1 space-y-4">
          {p.credentials.map((c) => (
            <Field
              key={c.key}
              label={c.label}
              htmlFor={id(`cred-${c.key}`)}
              required={c.required}
              error={err(`cred.${c.key}`)}
              hint={c.secret ? (c.isSet ? "Stored securely. Leave blank to keep the current value." : "Stored encrypted; never shown again.") : undefined}
            >
              <Input
                id={id(`cred-${c.key}`)}
                name={`cred.${c.key}`}
                type={c.secret ? "password" : "text"}
                autoComplete={c.secret ? "new-password" : "off"}
                data-1p-ignore
                data-lpignore="true"
                defaultValue={c.secret ? "" : c.display}
                placeholder={c.secret && c.isSet ? `${c.display} (leave blank to keep)` : ""}
                aria-invalid={err(`cred.${c.key}`) ? true : undefined}
              />
            </Field>
          ))}
          {p.settingFields.map((f) => (
            <Field key={f.key} label={f.label} htmlFor={id(`set-${f.key}`)} required={f.required} hint={f.hint} error={err(`set.${f.key}`)}>
              {f.type === "select" ? (
                <Select id={id(`set-${f.key}`)} name={`set.${f.key}`} defaultValue={p.settings[f.key] ?? f.options?.[0]}>
                  {f.options?.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  id={id(`set-${f.key}`)}
                  name={`set.${f.key}`}
                  type={f.type === "number" ? "number" : "text"}
                  autoComplete="off"
                  data-1p-ignore
                  data-lpignore="true"
                  min={f.type === "number" ? 0 : undefined}
                  defaultValue={p.settings[f.key] ?? ""}
                  aria-invalid={err(`set.${f.key}`) ? true : undefined}
                />
              )}
            </Field>
          ))}
        </CardBody>
        <div className="flex flex-wrap items-center gap-3 border-t border-border bg-surface-muted/50 px-5 py-3">
          <Button type="submit" size="sm" loading={pending}>
            {pending ? "Saving..." : isAuth ? "Save credentials" : "Save"}
          </Button>
          {state?.ok && <span className="text-[13px] font-medium text-success">Saved</span>}
          {state?.error && (
            <div className="min-w-0 flex-1">
              <FormMsg error={state.error} />
            </div>
          )}
        </div>
      </form>
    </Card>
  );
}
