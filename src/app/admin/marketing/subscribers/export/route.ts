import { NextResponse } from "next/server";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { csvRow } from "@/lib/products/csv";
import { listSubscribers } from "@/lib/marketing/subscribers";

export async function GET() {
  let user;
  try {
    user = await requirePermission("settings:manage");
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
  if (!(await limitBy("subscribers-export", user.id, 10, 60))) return NextResponse.json({ error: "Too many exports" }, { status: 429 });
  const list = await listSubscribers();
  const lines = [csvRow(["Email", "Status", "Source", "Subscribed at"])];
  for (const s of list) lines.push(csvRow([s.email, s.unsubscribed ? "unsubscribed" : "subscribed", s.source, s.at]));
  await audit(user.id, "marketing.subscribers.export", undefined, { rows: list.length });
  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="subscribers-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
