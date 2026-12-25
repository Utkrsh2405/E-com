"use client";

import { useActionState, useState } from "react";
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Checkbox, Field, Input, Spinner, Switch } from "@/components/ui";
import { FormActions, FormMsg, rowAction } from "@/components/ui/content";
import { saveWebhook, sendTestWebhook } from "@/lib/events/actions";

export function WebhookForm({
  allEvents,
  initial,
}: {
  allEvents: readonly string[];
  initial?: { id: string; url: string; events: string[]; isActive: boolean };
}) {
  const [state, action, pending] = useActionState(saveWebhook, undefined);
  const [url, setUrl] = useState(initial?.url ?? "");
  const [events, setEvents] = useState<string[]>(initial?.events ?? []);
  const [active, setActive] = useState(initial?.isActive ?? true);
  const fe = state?.fieldErrors ?? {};

  return (
    <Card className="mb-8 max-w-3xl">
      <CardHeader
        title={initial ? "Edit webhook" : "New webhook"}
        description="We POST signed JSON to this HTTPS endpoint when the selected events occur."
      />
      <form action={action}>
        <CardBody className="space-y-5">
          {initial && <input type="hidden" name="id" value={initial.id} />}
          <Field label="Endpoint URL" htmlFor="wh-url" hint="Must be https." error={fe.url} required>
            <Input
              id="wh-url"
              name="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/hooks/store"
              aria-invalid={fe.url ? true : undefined}
            />
          </Field>
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-text">Events</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {allEvents.map((ev) => (
                <div key={ev} className="rounded-lg border border-border px-3 py-2 hover:bg-surface-muted">
                  <Checkbox
                    name="events"
                    value={ev}
                    checked={events.includes(ev)}
                    onChange={(e) => setEvents((s) => (e.target.checked ? [...s, ev] : s.filter((x) => x !== ev)))}
                    label={<span className="font-mono text-xs">{ev}</span>}
                  />
                </div>
              ))}
            </div>
            {fe.events && <p role="alert" className="mt-1.5 text-[13px] text-danger">{fe.events}</p>}
          </fieldset>
          <Switch name="isActive" checked={active} onChange={(e) => setActive(e.target.checked)} label="Active" />
          <FormMsg error={state?.error} ok={state?.ok && !state.createdSecret ? "Saved." : undefined} />
          {state?.createdSecret && (
            <Alert tone="warning" title="Signing secret (shown only once, copy it now)">
              <code className="mt-1 block break-all rounded bg-surface px-2 py-1 font-mono text-xs text-text">{state.createdSecret}</code>
              <p className="mt-2 text-[13px]">
                Verify X-Signature = hex HMAC-SHA256 of &quot;&lt;X-Timestamp&gt;.&lt;raw body&gt;&quot; with this secret, and reject stale
                timestamps.
              </p>
            </Alert>
          )}
        </CardBody>
        <div className="border-t border-border px-5 py-3">
          <FormActions>
            <Button type="submit" loading={pending}>
              {pending ? "Saving..." : initial ? "Save changes" : "Add webhook"}
            </Button>
            {initial && (
              <ButtonLink href="/admin/webhooks" variant="ghost">
                Cancel
              </ButtonLink>
            )}
          </FormActions>
        </div>
      </form>
    </Card>
  );
}

export function TestButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(sendTestWebhook, undefined);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={rowAction}>
        {pending && <Spinner className="mr-1.5 h-3.5 w-3.5" />}
        {pending ? "Sending..." : "Send test"}
      </button>
      {state?.message && <span className={`text-[13px] ${state.ok ? "text-success" : "text-danger"}`}>{state.message}</span>}
    </form>
  );
}

