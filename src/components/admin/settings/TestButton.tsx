"use client";

import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import type { TestResult } from "@/lib/integrations/test-actions";

/** Runs a server-side connection test and shows the result inline (aria-live). */
export function TestButton({ action, label, className }: { action: () => Promise<TestResult>; label: string; className?: string }) {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<TestResult | null>(null);
  return (
    <div className={className}>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        loading={pending}
        onClick={() =>
          start(async () => {
            try {
              setRes(await action());
            } catch {
              setRes({ ok: false, message: "The test could not run. You may lack permission or your session expired." });
            }
          })
        }
      >
        {pending ? "Testing..." : label}
      </Button>
      <div aria-live="polite" className="mt-3">
        {res && (
          <Alert tone={res.ok ? "success" : "danger"}>
            {res.message}
            {res.details && res.details.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {res.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}
      </div>
    </div>
  );
}
