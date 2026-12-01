import { NextResponse } from "next/server";
import { issuesToRows } from "@/lib/import/check";
import { stringifyCsv } from "@/lib/import/csv";
import { getJob } from "@/lib/import/job";
import { collectIssues } from "@/lib/import/run";
import { guard } from "../_guard";

export async function GET(req: Request) {
  const g = await guard("import:run");
  if ("res" in g) return g.res;
  const id = new URL(req.url).searchParams.get("job") ?? "";
  const job = await getJob(id, g.user.id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const issues = [...(await collectIssues(job).catch(() => job.issues)), ...job.runIssues];
  return new Response(stringifyCsv(issuesToRows(issues)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="import-report-${id.slice(0, 8)}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
