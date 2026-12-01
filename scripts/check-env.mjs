#!/usr/bin/env node
// Friendly pre-deploy checklist. Usage: npm run deploy:check [-- --generate]
import { existsSync, readFileSync } from "node:fs";
import { evaluateEnv, generateSecrets, missingRequired } from "./lib/check-env-core.mjs";

if (process.argv.includes("--generate")) {
  console.log("# Paste these into Vercel > Settings > Environment Variables\n");
  for (const [k, v] of Object.entries(generateSecrets())) console.log(`${k}=${v}`);
  process.exit(0);
}

if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/\s+#.*$/, "").replace(/^(['"])(.*)\1$/, "$2");
  }
}

const c = (code, s) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s);
const items = evaluateEnv(process.env);
console.log("\nREQUIRED");
for (const i of items.filter((x) => x.required)) console.log(`  ${i.ok ? c(32, "[ok]") : c(31, "[missing]")} ${i.name}${i.ok ? "" : "  - " + i.hint}`);
console.log("\nOPTIONAL");
for (const i of items.filter((x) => !x.required)) console.log(`  ${i.ok ? c(32, "[ok]") : c(33, "[not set]")} ${i.name}${i.ok ? "" : "  - " + i.hint}`);

const dbUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_PRISMA_URL ?? process.env.POSTGRES_URL;
if (dbUrl) {
  try {
    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: dbUrl, connectionTimeoutMillis: 8000 });
    await Promise.race([
      (async () => {
        await client.connect();
        await client.query("SELECT 1");
        await client.end();
      })(),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timed out after 8s")), 8000)),
    ]);
    console.log(`\n  ${c(32, "[ok]")} Database connection works`);
  } catch (e) {
    const msg = String(e?.message ?? e).split(dbUrl).join("***");
    console.log(`\n  ${c(31, "[fail]")} Database connection failed: ${msg.slice(0, 200)}`);
    process.exitCode = 1;
  }
}

const missing = missingRequired(items);
if (missing.length) {
  console.log(c(31, `\n${missing.length} required item(s) missing.`) + " Run: npm run deploy:check -- --generate  to create secrets.\n");
  process.exitCode = 1;
} else if (!process.exitCode) console.log(c(32, "\nAll required settings look good.\n"));
process.exit(process.exitCode ?? 0);
