"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, CardBody } from "@/components/ui";
import { testPaymentConnection, type PaymentTestResult } from "@/lib/integrations/payment-test";

const TESTABLE = [
  { id: "razorpay", label: "Razorpay" },
  { id: "stripe", label: "Stripe" },
];

/** One-click "are my saved keys accepted by the gateway?" check. Results are plain English; no secrets are ever shown. */
export function PaymentTester() {
  const [results, setResults] = useState<Record<string, PaymentTestResult>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();

  function run(id: string) {
    setBusy(id);
    start(async () => {
      try {
        const r = await testPaymentConnection(id);
        setResults((x) => ({ ...x, [id]: r }));
      } catch {
        setResults((x) => ({ ...x, [id]: { ok: false, message: "The test could not run. Reload the page and try again." } }));
      } finally {
        setBusy(null);
      }
    });
  }

  return (
    <Card className="mt-6">
      <CardBody className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-text">Test my keys</h2>
          <p className="mt-1 text-sm text-muted">
            Save your keys first, then test. This asks the gateway whether it accepts them. If checkout shows &quot;payment provider is unavailable&quot;, start here.
          </p>
        </div>
        <div className="space-y-3">
          {TESTABLE.map((p) => {
            const r = results[p.id];
            return (
              <div key={p.id} className="space-y-2">
                <div className="flex items-center gap-3">
                  <Button type="button" variant="secondary" size="sm" loading={busy === p.id} onClick={() => run(p.id)}>
                    Test {p.label} keys
                  </Button>
                </div>
                {r && (
                  <div aria-live="polite">
                    <Alert tone={r.ok ? "success" : "danger"}>{r.message}</Alert>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </CardBody>
    </Card>
  );
}
