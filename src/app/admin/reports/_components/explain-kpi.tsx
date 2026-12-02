"use client";

import { AiPanel, SparkleIcon, useAi } from "@/components/ai";

/** "Explain this number" for a KPI tile. Sends only the metric label, value and period comparison. */
export function ExplainKpi({ enabled, label, value, previous, period }: { enabled: boolean; label: string; value: string; previous: string | null; period: string }) {
  const ai = useAi("report.explain");
  if (!enabled) return null;
  const run = () =>
    void ai.run({
      question: `Explain the "${label}" figure of ${value} for ${period}${previous ? ` (previous period: ${previous})` : ""}. What drives it and what should I check?`,
      rows: [],
    });
  const open = ai.pending || !!ai.data || !!ai.error;
  return (
    <div className="mt-2">
      {!open && (
        <button type="button" onClick={run} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          <SparkleIcon className="h-3 w-3" /> Explain this number
        </button>
      )}
      {open && <AiPanel title={label} loading={ai.pending} error={ai.error} markdown={ai.data?.markdown} onRegenerate={run} onClose={ai.reset} />}
    </div>
  );
}
