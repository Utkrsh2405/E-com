"use client";

import { useActionState } from "react";
import { Alert, Button, Select } from "@/components/ui";
import { runPageSpeed, type PsiState } from "./actions";

export function PageSpeedForm() {
  const [state, action, pending] = useActionState<PsiState, FormData>(runPageSpeed, {});
  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-wrap items-center gap-2">
        <Select name="strategy" aria-label="Device to test" className="w-auto" defaultValue="mobile">
          <option value="mobile">Mobile</option>
          <option value="desktop">Desktop</option>
        </Select>
        <Button type="submit" variant="primary" loading={pending}>Run PageSpeed check</Button>
        {pending && <span className="text-sm text-muted" role="status">Testing with Google, this can take up to a minute…</span>}
      </form>
      <div aria-live="polite">
        {!pending && state.error && <Alert tone="warning">{state.error}</Alert>}
        {!pending && state.result && (
          <div className="space-y-3">
            <p className="text-sm text-muted">{state.strategy === "desktop" ? "Desktop" : "Mobile"} lab test of {state.url}</p>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {[
                { label: "Performance score", value: state.result.performance === null ? "n/a" : `${state.result.performance}/100` },
                { label: "SEO score", value: state.result.seo === null ? "n/a" : `${state.result.seo}/100` },
                ...state.result.metrics,
              ].map((m) => (
                <div key={m.label} className="rounded-lg border border-border p-3">
                  <dt className="text-xs text-muted">{m.label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums text-text">{m.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
