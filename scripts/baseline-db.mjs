// One-time helper for "P3005: The database schema is not empty".
// Use ONLY when the database already holds THIS store's tables (e.g. created with `prisma db push`) but has no
// migration history. It marks the early migrations as already applied, then runs `prisma migrate deploy`
// for the rest (e.g. the blog migration).
//
//   npm.cmd run db:baseline          (Windows PowerShell)   |   npm run db:baseline
//
// The connection string is typed at a prompt (or read from BASELINE_URL) so it never lands in shell history
// or in a file. Use the DIRECT (non-pooled) Neon URL.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import pg from "pg";

const THROUGH = process.argv.find((a) => a.startsWith("--through="))?.slice(10) ?? "20261201120000_performance_indexes";

let url = process.env.BASELINE_URL?.trim();
if (!url) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  url = (await rl.question("Paste the DIRECT Neon connection string (postgresql://...): ")).trim();
  rl.close();
}
if (!/^postgres(ql)?:\/\//i.test(url)) {
  console.error("\nThat does not look like a postgresql:// connection string. Nothing was changed.");
  process.exit(1);
}
const host = new URL(url).host;
console.log(`\nDatabase host: ${host}`);

const client = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(host) ? undefined : { rejectUnauthorized: false } });
await client.connect();
const has = async (t) => (await client.query("select to_regclass($1) as r", [`public."${t}"`])).rows[0].r !== null;
const hasHistory = await has("_prisma_migrations");
const looksLikeStore = (await has("Product")) && (await has("Order")) && (await has("OrderItem"));
await client.end();

if (hasHistory) {
  console.log("This database already has migration history. No baseline needed: just redeploy.");
  process.exit(0);
}
if (!looksLikeStore) {
  console.error("\nThis database does not look like this store's database (no Product/Order tables).\nDo NOT baseline it. Create a NEW empty database and connect that one instead.");
  process.exit(1);
}

const all = readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const cut = all.indexOf(THROUGH);
if (cut < 0) {
  console.error(`Unknown migration ${THROUGH}.`);
  process.exit(1);
}
const toMark = all.slice(0, cut + 1);
console.log(`\nMarking as already applied (not executed): \n  ${toMark.join("\n  ")}\nThen applying the rest with migrate deploy.\n`);

const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url, DATABASE_URL_UNPOOLED: url };
const run = (args) => spawnSync("npx", ["prisma", ...args], { stdio: "inherit", shell: true, env });
for (const name of toMark) {
  if ((run(["migrate", "resolve", "--applied", name]).status ?? 1) !== 0) process.exit(1);
}
const dep = run(["migrate", "deploy"]);
process.exit(dep.status ?? 1);
