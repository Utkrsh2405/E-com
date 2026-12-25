import { NextResponse } from "next/server";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { withApiTiming } from "@/lib/speed/timing";

// Smoke-check endpoint for deploys: no secrets, no stack traces, never cached.
const HEADERS = { "Cache-Control": "no-store, max-age=0" };

async function check(): Promise<{ up: boolean; setupNeeded: boolean }> {
  const work = (async () => {
    await db.$queryRaw`SELECT 1`;
    const staff = await db.user.count({
      where: { isActive: true, OR: [{ role: { name: { not: "CUSTOMER" } } }, { extraRoles: { some: { role: { name: { not: "CUSTOMER" } } } } }] },
    });
    return { up: true, setupNeeded: staff === 0 };
  })();
  work.catch(() => {}); // a late rejection after the timeout must not become unhandled
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ up: boolean; setupNeeded: boolean }>((resolve) => {
    timer = setTimeout(() => resolve({ up: false, setupNeeded: false }), 3000);
  });
  try {
    return await Promise.race([work, timeout]);
  } catch {
    // SELECT 1 may succeed while the staff query fails (tables not migrated): report DB up only if SELECT 1 works.
    return { up: false, setupNeeded: false };
  } finally {
    clearTimeout(timer);
  }
}

export const GET = withApiTiming("GET /api/health", async () => {
  await connection();
  const r = await check();
  return NextResponse.json(
    {
      ok: r.up,
      db: r.up ? "up" : "down",
      setupNeeded: r.setupNeeded,
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? process.env.npm_package_version ?? "dev",
      time: new Date().toISOString(),
    },
    { status: r.up ? 200 : 503, headers: HEADERS },
  );
});
