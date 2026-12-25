"use client";

import { useActionState, useState, useTransition } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Field, Select, Switch } from "@/components/ui";
import { testAiProvider, type AiTestResult } from "@/lib/ai/actions";
import { saveAiPreferences } from "./actions";

type Props = {
  providers: { id: string; label: string }[];
  defaultProvider: string | null;
  features: { id: string; label: string; on: boolean }[];
  hourlyLimit: number;
};

export default function AiPreferences({ providers, defaultProvider, features, hourlyLimit }: Props) {
  const [state, action, pending] = useActionState(saveAiPreferences, undefined);
  const [selected, setSelected] = useState(defaultProvider ?? providers[0]?.id ?? "");
  const [testing, startTest] = useTransition();
  const [result, setResult] = useState<AiTestResult | null>(null);

  if (!providers.length) {
    return (
      <Alert tone="info" title="Add one API key to turn on AI everywhere">
        Save and activate a provider below. AI suggestions in the blog, catalog, pages and reports all use this one key.
      </Alert>
    );
  }

  return (
    <Card>
      <CardHeader title="Use across the admin" description="One default provider powers every AI suggestion. Keys are only entered on this page." />
      <form action={action}>
        <CardBody className="space-y-5">
          <Field label="Default provider" htmlFor="ai-default-provider" className="sm:max-w-xs">
            <Select id="ai-default-provider" name="defaultProvider" value={selected} onChange={(e) => { setSelected(e.target.value); setResult(null); }}>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-text">Enable AI in</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {features.map((f) => (
                <Switch key={f.id} name={`feature.${f.id}`} defaultChecked={f.on} label={f.label} />
              ))}
            </div>
          </fieldset>

          <p className="text-[13px] text-muted">
            Each admin user can make up to <strong className="text-text">{hourlyLimit}</strong> AI requests per hour.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="sm" loading={pending}>
              {pending ? "Saving..." : "Save preferences"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              loading={testing}
              onClick={() =>
                startTest(async () => {
                  setResult(null);
                  try {
                    setResult(await testAiProvider(selected));
                  } catch {
                    setResult({ ok: false, message: "The test could not run." });
                  }
                })
              }
            >
              {testing ? "Testing..." : "Test connection"}
            </Button>
            {state?.ok && <span className="text-[13px] font-medium text-success">Saved</span>}
          </div>
          {state?.error && <Alert tone="danger">{state.error}</Alert>}
          {result && <Alert tone={result.ok ? "success" : "danger"}>{result.message}</Alert>}
        </CardBody>
      </form>
    </Card>
  );
}
