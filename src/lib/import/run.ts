import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/guard";
import { getIdRules } from "@/lib/skugen";
import { applyProduct } from "./apply";
import { checkProduct, summarize } from "./check";
import { parseCsv } from "./csv";
import { groupRows, mapRows } from "./group";
import { MAX_STORED_ISSUES, dropJobData, getJobCsv, getJobStatus, saveJob, type ImportJob, type PreviewRow } from "./job";
import { loadCollections, loadLookups, loadMarketCurrency } from "./lookups";
import type { CheckedProduct, Issue, ProductDraft } from "./types";

const LOOKUP_BATCH = 200;
const CHUNK_PRODUCTS = 6;
const CHUNK_BUDGET_MS = 25_000;

async function loadDrafts(job: ImportJob): Promise<{ drafts: ProductDraft[]; fileIssues: Issue[]; marketCurrency: Map<string, string> } | null> {
  const csv = await getJobCsv(job.id);
  if (csv == null) return null;
  const parsed = parseCsv(csv, { delimiter: job.delimiter });
  const marketCurrency = await loadMarketCurrency();
  const { drafts, fileIssues } = groupRows(mapRows(parsed.rows.slice(1), job.mapping), { marketCurrency, mapping: job.mapping });
  return { drafts, fileIssues, marketCurrency };
}

/** Dry run: group + validate every product against the DB. Updates and saves the job (status "validated"). */
export async function validateJob(job: ImportJob): Promise<ImportJob> {
  const loaded = await loadDrafts(job);
  if (!loaded) throw new Error("Uploaded file expired; upload it again");
  const { drafts, fileIssues, marketCurrency } = loaded;
  const collections = await loadCollections();
  const checked: CheckedProduct[] = [];
  for (let i = 0; i < drafts.length; i += LOOKUP_BATCH) {
    const slice = drafts.slice(i, i + LOOKUP_BATCH);
    const lk = await loadLookups(slice, { collections, marketCurrency });
    for (const d of slice) checked.push(checkProduct(d, lk, job.options));
  }
  const summary = summarize(checked, fileIssues);
  const all = [...fileIssues, ...checked.flatMap((c) => c.draft.issues)];
  job.summary = summary;
  job.issuesTruncated = all.length > MAX_STORED_ISSUES;
  // keep errors first when capping
  job.issues = all.sort((a, b) => (a.level === b.level ? a.line - b.line : a.level === "error" ? -1 : 1)).slice(0, MAX_STORED_ISSUES);
  job.preview = checked.slice(0, 40).map<PreviewRow>((c) => ({
    handle: c.draft.handle,
    title: c.draft.title,
    action: c.blocked ? "blocked" : c.action,
    variants: c.draft.variants.length,
    images: c.draft.images.length,
    errors: c.draft.issues.filter((i) => i.level === "error").length,
    warnings: c.draft.issues.filter((i) => i.level === "warning").length,
    blocked: c.blocked,
  }));
  job.totalProducts = drafts.length;
  job.cursor = 0;
  job.status = "validated";
  await saveJob(job);
  return job;
}

/** All issues (recomputed) for the error-report CSV. */
export async function collectIssues(job: ImportJob): Promise<Issue[]> {
  const loaded = await loadDrafts(job);
  if (!loaded) return job.issues;
  const { drafts, fileIssues, marketCurrency } = loaded;
  const collections = await loadCollections();
  const out: Issue[] = [...fileIssues];
  for (let i = 0; i < drafts.length; i += LOOKUP_BATCH) {
    const slice = drafts.slice(i, i + LOOKUP_BATCH);
    const lk = await loadLookups(slice, { collections, marketCurrency });
    for (const d of slice) out.push(...checkProduct(d, lk, job.options).draft.issues);
  }
  return out;
}

/** Atomic cross-request lock (single SQL statement); a stale lock expires after the chunk budget + slack. */
async function acquireLock(id: string): Promise<boolean> {
  const until = Date.now() + CHUNK_BUDGET_MS + 20_000;
  const key = `import-lock:${id}`;
  const rows = await db.$queryRaw<{ key: string }[]>`
    INSERT INTO "StoreSetting" ("key", "value", "updatedAt") VALUES (${key}, to_jsonb(${until}::bigint), NOW())
    ON CONFLICT ("key") DO UPDATE SET "value" = to_jsonb(${until}::bigint), "updatedAt" = NOW()
    WHERE (("StoreSetting"."value")::text)::bigint < ${Date.now()}::bigint
    RETURNING "key"`;
  return rows.length === 1;
}
async function releaseLock(id: string): Promise<void> {
  await db.storeSetting.deleteMany({ where: { key: `import-lock:${id}` } });
}

/** Processes the next few products. Safe to call repeatedly; resumable via job.cursor. */
export async function runNextChunk(job: ImportJob, user: { id: string }): Promise<ImportJob> {
  if (job.status === "cancelled" || job.status === "done") return job;
  if (job.status !== "validated" && job.status !== "running") throw new Error("Validate the file before importing");
  if (job.summary && job.summary.errors > 0 && job.summary.blocked === job.summary.products) throw new Error("Nothing importable: fix the errors first");
  if (!(await acquireLock(job.id))) throw new Error("Another chunk is still running for this import");

  job.lockUntil = Date.now() + CHUNK_BUDGET_MS + 20_000;
  const firstRun = job.status === "validated";
  job.status = "running";
  await saveJob(job);

  try {
    const loaded = await loadDrafts(job);
    if (!loaded) throw new Error("Uploaded file expired; upload it again");
    const { drafts, marketCurrency } = loaded;
    const [collections, rules, markets] = await Promise.all([loadCollections(), getIdRules(), db.market.findMany({ select: { id: true, handle: true } })]);
    const marketIds = new Map(markets.map((m) => [m.handle, m.id]));
    const reservedSkus = new Set<string>();
    const started = Date.now();

    if (firstRun) await audit(user.id, "import.start", { type: "ImportJob", id: job.id }, { file: job.fileName, products: drafts.length, mode: job.options.mode });

    while (job.cursor < drafts.length && Date.now() - started < CHUNK_BUDGET_MS) {
      if ((await getJobStatus(job.id)) === "cancelled") {
        job.status = "cancelled";
        break;
      }
      const slice = drafts.slice(job.cursor, job.cursor + CHUNK_PRODUCTS);
      const lk = await loadLookups(slice, { collections, marketCurrency });
      for (const d of slice) {
        const c = checkProduct(d, lk, job.options);
        if (c.blocked) {
          job.totals.blocked++;
          continue;
        }
        const r = await applyProduct(c, { userId: user.id, rules, options: job.options, marketIds, reservedSkus });
        if (r.outcome === "created") job.totals.created++;
        else if (r.outcome === "updated") job.totals.updated++;
        else if (r.outcome === "skipped") job.totals.skipped++;
        else job.totals.failed++;
        job.totals.images += r.images;
        job.totals.imagesFailed += r.imagesFailed;
        const push = (level: Issue["level"], code: string, message: string) => {
          if (job.runIssues.length < 1000) job.runIssues.push({ line: d.firstLine, handle: d.handle, level, code, message });
        };
        if (r.outcome === "failed") push("error", "import-failed", r.message ?? "Failed");
        for (const w of r.warnings) push("warning", "import-warning", w);
        // Release memory for the shared reserved set: SKUs are now in the DB.
        if (reservedSkus.size > 5000) reservedSkus.clear();
      }
      job.cursor += slice.length;
      await saveJob(job);
    }

    // Another tab may have cancelled while we worked: re-read before finalising.
    if (job.cursor >= drafts.length) {
      job.status = "done";
      revalidateTag("products", "max");
      revalidateTag("collections", "max");
      revalidatePath("/admin/products");
      await audit(user.id, "import.finish", { type: "ImportJob", id: job.id }, { ...job.totals, file: job.fileName });
      await dropJobData(job.id);
    }
  } catch (e) {
    job.status = "failed";
    job.error = e instanceof Error ? e.message.slice(0, 200) : "Import failed";
  } finally {
    job.lockUntil = 0;
    await saveJob(job);
    await releaseLock(job.id).catch(() => {});
    if (job.status === "cancelled") await dropJobData(job.id);
  }
  return job;
}
