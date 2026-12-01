import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/settings/store";
import type { Mapping } from "./columns";
import { DEFAULT_OPTIONS, type ImportOptions, type ImportSummary, type Issue } from "./types";

export type JobStatus = "uploaded" | "validated" | "running" | "done" | "cancelled" | "failed";

export type JobTotals = { created: number; updated: number; skipped: number; failed: number; blocked: number; images: number; imagesFailed: number };

export type PreviewRow = { handle: string; title: string; action: string; variants: number; images: number; errors: number; warnings: number; blocked: boolean };

export type ImportJob = {
  id: string;
  userId: string;
  fileName: string;
  createdAt: string;
  updatedAt: string;
  status: JobStatus;
  headers: string[];
  sample: string[][]; // first rows, for the mapping step
  rowCount: number;
  truncated: boolean;
  delimiter: string;
  mapping: Mapping;
  options: ImportOptions;
  summary: ImportSummary | null;
  preview: PreviewRow[];
  issues: Issue[]; // validation issues, capped
  issuesTruncated: boolean;
  cursor: number; // products processed so far
  totalProducts: number;
  totals: JobTotals;
  runIssues: Issue[]; // failures/warnings from the run, capped
  lockUntil: number; // epoch ms; guards against two tabs processing chunks at once
  error?: string;
};

export const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const MAX_STORED_ISSUES = 3000;
const jobKey = (id: string) => `import-job:${id}`;
const dataKey = (id: string) => `import-data:${id}`;

const emptyTotals = (): JobTotals => ({ created: 0, updated: 0, skipped: 0, failed: 0, blocked: 0, images: 0, imagesFailed: 0 });

export async function createJob(args: { userId: string; fileName: string; csv: string; headers: string[]; sample: string[][]; rowCount: number; truncated: boolean; delimiter: string; mapping: Mapping }): Promise<ImportJob> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const job: ImportJob = {
    id,
    userId: args.userId,
    fileName: args.fileName.slice(0, 120),
    createdAt: now,
    updatedAt: now,
    status: "uploaded",
    headers: args.headers,
    sample: args.sample,
    rowCount: args.rowCount,
    truncated: args.truncated,
    delimiter: args.delimiter,
    mapping: args.mapping,
    options: DEFAULT_OPTIONS,
    summary: null,
    preview: [],
    issues: [],
    issuesTruncated: false,
    cursor: 0,
    totalProducts: 0,
    totals: emptyTotals(),
    runIssues: [],
    lockUntil: 0,
  };
  await setSetting(dataKey(id), { csv: args.csv });
  await setSetting(jobKey(id), job);
  return job;
}

/** Returns the job only if it belongs to `userId` (IDOR guard). */
export async function getJob(id: string, userId: string): Promise<ImportJob | null> {
  if (!ID_RE.test(id)) return null;
  const job = await getSetting<ImportJob | null>(jobKey(id), (v) => v as ImportJob, null);
  if (!job || job.userId !== userId) return null;
  return job;
}

export async function getJobStatus(id: string): Promise<JobStatus | null> {
  const row = await db.storeSetting.findUnique({ where: { key: jobKey(id) }, select: { value: true } });
  return ((row?.value as { status?: JobStatus } | null)?.status) ?? null;
}

export async function saveJob(job: ImportJob): Promise<void> {
  job.updatedAt = new Date().toISOString();
  await setSetting(jobKey(job.id), job);
}

export async function getJobCsv(id: string): Promise<string | null> {
  if (!ID_RE.test(id)) return null;
  return getSetting<string | null>(dataKey(id), (v) => (v && typeof v === "object" && typeof (v as { csv?: unknown }).csv === "string" ? (v as { csv: string }).csv : null), null);
}

export async function dropJobData(id: string): Promise<void> {
  if (!ID_RE.test(id)) return;
  await db.storeSetting.deleteMany({ where: { key: dataKey(id) } });
}

/** Recent jobs of a user (most recent first) for the "resume" list. */
export async function listJobs(userId: string, limit = 8): Promise<ImportJob[]> {
  const rows = await db.storeSetting.findMany({ where: { key: { startsWith: "import-job:" } }, orderBy: { updatedAt: "desc" }, take: 50 });
  return rows
    .map((r) => r.value as unknown as ImportJob)
    .filter((j) => j && j.userId === userId)
    .slice(0, limit);
}

/** Housekeeping: drop data blobs and jobs older than 7 days (called opportunistically on upload). */
export async function pruneOldJobs(): Promise<void> {
  const cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  await db.storeSetting.deleteMany({ where: { OR: [{ key: { startsWith: "import-job:" } }, { key: { startsWith: "import-data:" } }], updatedAt: { lt: cutoff } } });
}
