import { requirePermission } from "@/lib/guard";
import { getJob, listJobs } from "@/lib/import/job";
import { PageHeader, ButtonLink } from "@/components/ui";
import { ImportWizard } from "./wizard";
import { toView } from "./view";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const user = await requirePermission("import:run");
  const { job: jobId } = await searchParams;
  const [job, recent] = await Promise.all([jobId ? getJob(jobId, user.id) : null, listJobs(user.id, 6)]);
  return (
    <div>
      <PageHeader
        title="Import products"
        description="Bulk create or update products, variations, stock, prices (including per-market prices), images and collections from a CSV file."
        actions={
          <ButtonLink href="/admin/import/export" variant="secondary">
            Export data
          </ButtonLink>
        }
      />
      <ImportWizard
        key={job?.id ?? "new"}
        initialJob={job ? toView(job) : null}
        recent={recent.filter((j) => j.status !== "done" && j.status !== "cancelled").map((j) => ({ id: j.id, fileName: j.fileName, status: j.status, updatedAt: j.updatedAt }))}
      />
    </div>
  );
}
