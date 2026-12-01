import { db } from "@/lib/db";
import { buildTemplate, type TemplateKind } from "@/lib/import/templates";
import { guard } from "../_guard";

const NAMES: Record<TemplateKind, string> = {
  full: "product-import-template.csv",
  minimal: "product-import-minimal.csv",
  sample: "product-import-sample-variations.csv",
};

export async function GET(req: Request) {
  const g = await guard("import:run");
  if ("res" in g) return g.res;
  const kind = new URL(req.url).searchParams.get("kind");
  const k: TemplateKind = kind === "minimal" || kind === "sample" ? kind : "full";
  const markets =
    k === "minimal" ? [] : (await db.market.findMany({ where: { isPrimary: false }, orderBy: { handle: "asc" }, select: { handle: true } })).map((m) => m.handle);
  return new Response(buildTemplate(k, markets), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${NAMES[k]}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
