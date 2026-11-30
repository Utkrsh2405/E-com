import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processDueCheckouts } from "@/lib/abandoned/engine";

const sha = (s: string) => createHash("sha256").update(s).digest();

// Abandoned-checkout recovery cron. Call every ~15 min with `Authorization: Bearer $CRON_SECRET`.
// 503 when CRON_SECRET is unset. Returns counts only (no emails, ids or errors).
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron not configured" }, { status: 503 });
  const header = req.headers.get("authorization") ?? "";
  if (!timingSafeEqual(sha(header), sha(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const r = await processDueCheckouts({ limit: 100 });
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("abandoned cron failed", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
