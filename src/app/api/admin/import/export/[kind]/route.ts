import { NextResponse } from "next/server";
import { audit } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { EXPORT_KINDS, exportFilename, exportParams, exportStream, type ExportKind } from "@/lib/import/export";
import { guard } from "../../_guard";

export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  if (!(EXPORT_KINDS as readonly string[]).includes(kind)) return NextResponse.json({ error: "Unknown export" }, { status: 404 });
  const k = kind as ExportKind;
  // Orders may be exported with either permission; everything else needs import:run.
  const g = k === "orders" ? await guard("reports:export", "import:run") : await guard("import:run");
  if ("res" in g) return g.res;
  if (!(await limitBy("export", g.user.id, 30, 3600))) return NextResponse.json({ error: "Too many exports; try again later" }, { status: 429 });

  const params = exportParams.safeParse(Object.fromEntries([...new URL(req.url).searchParams].filter(([, v]) => v.trim() !== "")));
  if (!params.success) return NextResponse.json({ error: "Invalid filters" }, { status: 400 });

  await audit(g.user.id, "export.download", { type: "Export", id: k }, { kind: k, filters: Object.keys(params.data) });
  return new Response(exportStream(k, params.data), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFilename(k)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
