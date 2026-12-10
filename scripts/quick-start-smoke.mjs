import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const url = new URL(process.env.DATABASE_URL ?? "");
assert.ok(["postgres:", "postgresql:"].includes(url.protocol));
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
assert.equal(url.pathname, "/ecom_quick_start");
assert.equal(url.search, "", "Use a plain connection URL for the disposable database");

const email = "quick-start@example.test";
const env = {
  ...process.env,
  CI: "1",
  // Prisma prefers DIRECT_URL when migrating. Use the same disposable database for every step.
  DATABASE_URL: url.href,
  DIRECT_URL: url.href,
  NEXT_TELEMETRY_DISABLED: "1",
  SEED_ADMIN_EMAIL: email,
  SEED_ADMIN_PASSWORD: "QuickStartLocalTest123!",
};
const pool = new pg.Pool({ connectionString: url.href });

function runScript(script) {
  const result = spawnSync("npm", ["run", script], { env, stdio: "inherit" });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `npm run ${script} failed (${result.signal ?? result.status})`);
}

async function checkSeed() {
  const { rows: [counts] } = await pool.query(`
    SELECT
      (SELECT count(*)::int FROM "User" u JOIN "Role" r ON r.id = u."roleId"
        WHERE u.email = $1 AND r.name = 'SUPER_ADMIN') AS admins,
      (SELECT count(*)::int FROM "Product") AS products,
      (SELECT count(*)::int FROM "Product" WHERE slug IN
        ('demo-canvas-tote', 'demo-ceramic-mug', 'demo-steel-bottle')) AS demo_products,
      (SELECT count(*)::int FROM "Collection") AS collections,
      (SELECT count(*)::int FROM "Collection" WHERE slug = 'demo-everyday') AS demo_collections,
      (SELECT count(*)::int FROM "Market") AS markets,
      (SELECT count(*)::int FROM "Market"
        WHERE handle = 'india' AND "isPrimary" = true) AS default_markets
  `, [email]);
  assert.deepEqual(counts, {
    admins: 1, products: 3, demo_products: 3, collections: 1, demo_collections: 1,
    markets: 1, default_markets: 1,
  });
}

async function checkStartup() {
  const app = spawn(process.execPath, [
    "node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3100",
  ], { env, stdio: "inherit" });
  const done = once(app, "exit").then(() => null, (error) => error);
  try {
    for (let attempt = 0; attempt < 30; attempt++) {
      if (app.exitCode !== null || app.signalCode !== null) break;
      const health = await fetch("http://127.0.0.1:3100/api/health", {
        signal: AbortSignal.timeout(1500),
      }).then((response) => response.ok ? response.json() : null).catch(() => null);
      if (health?.ok === true && health.db === "up" && health.setupNeeded === false) {
        console.log("Quick Start app is healthy and sees the seeded admin.");
        return;
      }
      await delay(1000);
    }
    throw new Error("Quick Start app did not return a healthy, seeded response");
  } finally {
    app.kill();
    const launchError = await done;
    if (launchError) throw launchError;
  }
}

try {
  const { rows } = await pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
  assert.equal(rows.length, 0, "Create a fresh ecom_quick_start database before running the smoke test");
  runScript("db:migrate:deploy");
  for (let attempt = 0; attempt < 2; attempt++) {
    runScript("seed");
    await checkSeed();
  }
  console.log("Quick Start seed records verified after both runs.");
  await checkStartup();
} finally {
  await pool.end();
}
