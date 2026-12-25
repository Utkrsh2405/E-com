"use client";

import { useActionState } from "react";
import { saveAbandonedConfig } from "@/lib/abandoned/actions";
import type { AbandonedConfig } from "@/lib/abandoned/config";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Switch } from "@/components/ui";

export default function SettingsForm({ config }: { config: AbandonedConfig }) {
  const [state, action, pending] = useActionState(saveAbandonedConfig, undefined);
  return (
    <Card>
      <CardHeader title="Recovery settings" description="Email 1 goes out after 1 hour, email 2 after 24 hours, email 3 after 72 hours (maximum 3). Run the cron at /api/cron/abandoned every 15 minutes." />
      <CardBody>
        <form action={action} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4"><Switch name="enabled" defaultChecked={config.enabled} label="Send automatic recovery emails" /></div>
          <Field label="Quiet hours start" htmlFor="qs" hint="Store local hour, 0-23"><Input id="qs" name="quietStartHour" type="number" min={0} max={23} defaultValue={config.quietStartHour} /></Field>
          <Field label="Quiet hours end" htmlFor="qe" hint="Equal start and end disables"><Input id="qe" name="quietEndHour" type="number" min={0} max={23} defaultValue={config.quietEndHour} /></Field>
          <Field label="UTC offset (minutes)" htmlFor="tz" hint="IST is 330"><Input id="tz" name="tzOffsetMinutes" type="number" min={-720} max={840} defaultValue={config.tzOffsetMinutes} /></Field>
          <Field label="Max emails / address / day" htmlFor="cap"><Input id="cap" name="perEmailDailyCap" type="number" min={1} max={5} defaultValue={config.perEmailDailyCap} /></Field>
          <div className="sm:col-span-2 lg:col-span-4"><Switch name="incentiveEnabled" defaultChecked={config.incentiveEnabled} label="Add a single-use discount code to email 2" /></div>
          <Field label="Discount %" htmlFor="ip"><Input id="ip" name="incentivePercent" type="number" min={1} max={50} defaultValue={config.incentivePercent} /></Field>
          <Field label="Valid for (days)" htmlFor="iv"><Input id="iv" name="incentiveValidDays" type="number" min={1} max={14} defaultValue={config.incentiveValidDays} /></Field>
          <div className="flex items-end gap-3 sm:col-span-2">
            <Button type="submit" variant="primary" loading={pending}>Save settings</Button>
            {state?.ok && <Alert tone="success" className="flex-1">{state.ok}</Alert>}
            {state?.error && <Alert tone="danger" className="flex-1">{state.error}</Alert>}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
