"use client";

import { AiPanel, AiSparkle, useAi } from "@/components/ai";

type Cell = string | number | null;

/** Sends only the aggregated rows already on screen (no customer data) and shows AI findings. User-triggered. */
export function AiInsights({ enabled, title, columns, rows }: { enabled: boolean; title: string; columns: string[]; rows: Record<string, Cell>[] }) {
  const ai = useAi("report.insights");
  const run = () => void ai.run({ title: title.slice(0, 200), columns: columns.slice(0, 12), rows: rows.slice(0, 60) });
  const d = ai.data;
  const started = ai.pending || !!d || !!ai.error;
  return (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-text">AI insights</h3>
          <p className="text-xs text-muted">Summary, findings and next steps from these numbers. Only totals and grouped rows are sent.</p>
        </div>
        {!started && <AiSparkle enabled={enabled} onClick={run} label="Analyse this report" />}
      </div>
      {started && (
        <AiPanel className="mt-3" title="Insights" loading={ai.pending} error={ai.error} markdown={d?.markdown} onRegenerate={run} onClose={ai.reset}>
          {d && d.actions.length > 0 && (
            <div className="mt-3">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">Recommended actions</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-text">
                {d.actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}
        </AiPanel>
      )}
    </div>
  );
}
