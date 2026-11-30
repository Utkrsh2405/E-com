"use server";

import { z } from "zod";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { validateMapping } from "@/lib/import/columns";
import { dropJobData, getJob, saveJob } from "@/lib/import/job";
import { runNextChunk, validateJob } from "@/lib/import/run";
import { toView, type JobView } from "./view";

export type ActionResult = { ok: true; job: JobView } | { ok: false; error: string };

const optionsSchema = z.object({
  mode: z.enum(["upsert", "skip", "create"]),
  createCollections: z.boolean(),
  downloadImages: z.boolean(),
  autoIds: z.boolean(),
});

const validateInput = z.object({ jobId: z.string().max(64), mapping: z.array(z.string().max(80)).max(80), options: optionsSchema });

async function load(jobId: string) {
  const user = await requirePermission("import:run");
  const job = await getJob(jobId, user.id);
  if (!job) throw new Error("Import not found (it may have expired); upload the file again");
  return { user, job };
}

const fail = (e: unknown): ActionResult => ({ ok: false, error: e instanceof Error && !/^Prisma|prisma/.test(e.message) ? e.message.slice(0, 300) : "Something went wrong" });

/** Step 3 -> 4: saves mapping + options and runs the dry run. */
export async function validateImport(input: unknown): Promise<ActionResult> {
  try {
    const parsed = validateInput.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Invalid request" };
    const { user, job } = await load(parsed.data.jobId);
    if (job.status === "running" || job.status === "done") return { ok: false, error: "This import already started" };
    if (!(await limitBy("import-validate", user.id, 60, 3600))) return { ok: false, error: "Too many validations; wait a few minutes" };
    const mapping = validateMapping(parsed.data.mapping, job.headers.length);
    if (!mapping) return { ok: false, error: "Invalid column mapping (a field can be mapped to one column only)" };
    if (!mapping.includes("title") && !mapping.includes("handle")) return { ok: false, error: "Map a Title or Handle column" };
    job.mapping = mapping;
    job.options = parsed.data.options;
    job.runIssues = [];
    job.totals = { created: 0, updated: 0, skipped: 0, failed: 0, blocked: 0, images: 0, imagesFailed: 0 };
    return { ok: true, job: toView(await validateJob(job)) };
  } catch (e) {
    return fail(e);
  }
}

/** Step 5: processes the next chunk; the client calls this repeatedly until status is done/cancelled/failed. */
export async function importChunk(jobId: string): Promise<ActionResult> {
  try {
    const { user, job } = await load(String(jobId).slice(0, 64));
    return { ok: true, job: toView(await runNextChunk(job, user)) };
  } catch (e) {
    return fail(e);
  }
}

export async function cancelImport(jobId: string): Promise<ActionResult> {
  try {
    const { user, job } = await load(String(jobId).slice(0, 64));
    if (job.status === "done" || job.status === "cancelled") return { ok: true, job: toView(job) };
    job.status = "cancelled";
    await saveJob(job);
    await audit(user.id, "import.cancel", { type: "ImportJob", id: job.id }, { processed: job.cursor, of: job.totalProducts });
    // A chunk in flight sees the status on its next loop and cleans the data blob itself.
    if (job.lockUntil <= Date.now()) await dropJobData(job.id);
    return { ok: true, job: toView(job) };
  } catch (e) {
    return fail(e);
  }
}

export async function loadJob(jobId: string): Promise<ActionResult> {
  try {
    const { job } = await load(String(jobId).slice(0, 64));
    return { ok: true, job: toView(job) };
  } catch (e) {
    return fail(e);
  }
}
