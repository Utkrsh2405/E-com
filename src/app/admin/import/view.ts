import type { ImportJob } from "@/lib/import/job";
import type { ImportOptions, ImportSummary, Issue } from "@/lib/import/types";

/** What the browser sees: never the CSV, capped issue lists. */
export type JobView = {
  id: string;
  fileName: string;
  status: ImportJob["status"];
  headers: string[];
  sample: string[][];
  rowCount: number;
  mapping: ImportJob["mapping"];
  options: ImportOptions;
  summary: ImportSummary | null;
  preview: ImportJob["preview"];
  issues: Issue[];
  issuesTotal: number;
  cursor: number;
  totalProducts: number;
  totals: ImportJob["totals"];
  runIssues: Issue[];
  error?: string;
};

export function toView(j: ImportJob): JobView {
  return {
    id: j.id,
    fileName: j.fileName,
    status: j.status,
    headers: j.headers,
    sample: j.sample ?? [],
    rowCount: j.rowCount,
    mapping: j.mapping,
    options: j.options,
    summary: j.summary,
    preview: j.preview,
    issues: j.issues.slice(0, 300),
    issuesTotal: j.issues.length,
    cursor: j.cursor,
    totalProducts: j.totalProducts,
    totals: j.totals,
    runIssues: j.runIssues.slice(0, 100),
    error: j.error,
  };
}
