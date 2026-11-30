import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { purgeAuditLog } from "@/lib/audit-retention";
import { expirePendingOrders } from "@/lib/orders/expire";


function sha(s: string) {
  return createHash("sha256").update(s).digest();
}

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron not configured" }, { status: 503 });
  const header = req.headers.get("authorization") ?? "";
  // Hash both sides so timingSafeEqual gets equal-length input and length is not leaked.
  if (!timingSafeEqual(sha(header), sha(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const r = await expirePendingOrders({ olderThanMinutes: 60, limit: 100 });
    const auditPurged = await purgeAuditLog(365).catch(() => 0);
    return NextResponse.json({ ...r, auditPurged });
  } catch (e) {
    console.error("expire-orders cron failed", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
