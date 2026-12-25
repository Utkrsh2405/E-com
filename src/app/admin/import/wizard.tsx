"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, cn } from "@/components/ui";
import { cancelImport, importChunk, loadJob, validateImport, type ActionResult } from "./actions";
import type { JobView } from "./view";
import { MappingStep } from "./mapping-step";
import { ReviewStep } from "./review-step";
import { UploadStep } from "./upload-step";

type Recent = { id: string; fileName: string; status: string; updatedAt: string };

const STEPS = ["Template", "Upload", "Map columns", "Validate", "Import"] as const;

function stepOf(job: JobView | null): number {
  if (!job) return 0;
  if (job.status === "uploaded") return 2;
  if (job.status === "validated") return 3;
  return 4;
}

export function ImportWizard({ initialJob, recent }: { initialJob: JobView | null; recent: Recent[] }) {
  const [job, setJob] = useState<JobView | null>(initialJob);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);
  const step = stepOf(job);

  const apply = useCallback((r: ActionResult): JobView | null => {
    if (r.ok) {
      setError(null);
      setJob(r.job);
      return r.job;
    }
    setError(r.error);
    return null;
  }, []);

  function onUploaded(jobId: string) {
    window.history.replaceState(null, "", `/admin/import?job=${jobId}`);
    void loadJob(jobId).then(apply);
  }

  async function validate(mapping: JobView["mapping"], options: JobView["options"]) {
    if (!job) return;
    setBusy(true);
    apply(await validateImport({ jobId: job.id, mapping, options }));
    setBusy(false);
  }

  const run = useCallback(async () => {
    if (!job || running) return;
    stop.current = false;
    setRunning(true);
    let id = job.id;
    for (let guard = 0; guard < 5000 && !stop.current; guard++) {
      const r = await importChunk(id);
      const j = apply(r);
      if (!j) {
        // A lock held by a chunk in flight (another tab) is retryable; anything else stops.
        if (r.ok === false && /still running/.test(r.error)) {
          await new Promise((res) => setTimeout(res, 3000));
          continue;
        }
        break;
      }
      id = j.id;
      if (j.status !== "running") break;
    }
    setRunning(false);
  }, [job, running, apply]);

  async function cancel() {
    if (!job) return;
    stop.current = true;
    apply(await cancelImport(job.id));
  }

  // Stop the loop if the page is left.
  useEffect(() => () => void (stop.current = true), []);

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap gap-2 text-sm" aria-label="Import steps">
        {STEPS.map((s, i) => (
          <li
            key={s}
            aria-current={i === step || (step === 0 && i === 1) ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1",
              i < step ? "border-accent/40 bg-accent/10 text-text" : i === step ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted",
            )}
          >
            <span className="font-semibold">{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      {error && (
        <Alert tone="danger" title="Something needs attention">
          {error}
        </Alert>
      )}

      {step < 2 && <UploadStep onUploaded={onUploaded} recent={recent} />}

      {step === 2 && job && <MappingStep job={job} busy={busy} onValidate={validate} />}

      {step === 3 && job && (
        <ReviewStep
          job={job}
          busy={busy || running}
          onBack={() => setJob({ ...job, status: "uploaded" })}
          onRevalidate={() => validate(job.mapping, job.options)}
          onStart={run}
        />
      )}

      {step === 4 && job && (
        <Card>
          <CardHeader
            title={job.status === "done" ? "Import finished" : job.status === "cancelled" ? "Import cancelled" : job.status === "failed" ? "Import failed" : "Importing..."}
            description={`${job.fileName}: ${job.cursor.toLocaleString("en-US")} of ${job.totalProducts.toLocaleString("en-US")} products processed`}
          />
          <CardBody className="space-y-4">
            <div className="h-3 w-full overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-valuemin={0} aria-valuemax={job.totalProducts} aria-valuenow={job.cursor} aria-label="Import progress">
              <div className="h-full bg-accent transition-all" style={{ width: `${job.totalProducts ? Math.round((job.cursor / job.totalProducts) * 100) : 0}%` }} />
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {(
                [
                  ["Created", job.totals.created],
                  ["Updated", job.totals.updated],
                  ["Skipped", job.totals.skipped + job.totals.blocked],
                  ["Failed", job.totals.failed],
                  ["Images imported", job.totals.images],
                  ["Images failed", job.totals.imagesFailed],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-border p-3">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-lg font-semibold">{v.toLocaleString("en-US")}</dd>
                </div>
              ))}
            </dl>
            {job.error && <Alert tone="danger">{job.error}</Alert>}
            {job.runIssues.length > 0 && (
              <div className="max-h-56 overflow-auto rounded-lg border border-border p-3 text-sm">
                <p className="mb-2 font-medium">Notes from the run</p>
                <ul className="space-y-1">
                  {job.runIssues.map((i, k) => (
                    <li key={k} className={i.level === "error" ? "text-danger" : "text-muted"}>
                      Line {i.line} ({i.handle}): {i.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {(job.status === "running" || job.status === "failed") && !running && <Button onClick={run}>{job.status === "failed" ? "Retry from where it stopped" : "Resume import"}</Button>}
              {running && (
                <Button variant="danger" onClick={cancel}>
                  Cancel import
                </Button>
              )}
              <a className="inline-flex h-10 items-center rounded-lg border border-border-strong px-4 text-sm hover:bg-surface-muted" href={`/api/admin/import/report?job=${job.id}`}>
                Download report (CSV)
              </a>
              {(job.status === "done" || job.status === "cancelled") && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    window.history.replaceState(null, "", "/admin/import");
                    setJob(null);
                  }}
                >
                  Import another file
                </Button>
              )}
            </div>
            {job.status === "done" && <p className="text-sm text-muted">Product and collection caches were refreshed. Created products are in Draft unless the file said otherwise.</p>}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
