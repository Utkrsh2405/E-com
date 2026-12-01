// Runs `prisma migrate deploy` during the build.
// - Local builds without a database: skip with a warning (so `npm run build` still works for quick checks).
// - On Vercel / CI without a database: STOP with a clear message. The storefront reads the database while the
//   pages are generated, so continuing would only produce a confusing wall of errors later in the build.
import { spawnSync } from "node:child_process";

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL_UNPOOLED ?? process.env.POSTGRES_URL_NON_POOLING ?? process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
const onHost = Boolean(process.env.VERCEL || process.env.CI);

if (!url) {
  if (onHost) {
    console.error(`
============================================================================
 BUILD STOPPED: no database is configured.

 This deployment has no DATABASE_URL, so the site cannot be built or run.

 Fix (2 minutes):
   1. Vercel > your project > Settings > Environment Variables
   2. Add these (tick Production, Preview AND Development):
        DATABASE_URL   your database's POOLED connection string
        DIRECT_URL     your database's DIRECT (non-pooled) connection string
        AUTH_SECRET    random secret   (npm run deploy:check -- --generate)
        ENCRYPTION_KEY 32-byte base64  (same command)
        CRON_SECRET    random secret   (same command)
        SETUP_TOKEN    random secret   (same command)
   3. Deployments > ... > Redeploy.
 Full guide: DEPLOY.md
============================================================================
`);
    process.exit(1);
  }
  console.warn("\n[deploy] DATABASE_URL is not set: SKIPPING database migrations (local build).\n");
  process.exit(0);
}

for (const name of ["AUTH_SECRET", "ENCRYPTION_KEY"]) {
  if (!process.env[name]) console.warn(`[deploy] WARNING: ${name} is not set. The build can continue, but sign-in or saved API keys will not work until you add it.`);
}

// The host is not a secret (no user, password or path): it lets you confirm WHICH database this build uses.
let host = "unknown";
try {
  host = new URL(url).host;
} catch {}
console.log(`[deploy] Database host: ${host}`);

const r = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", shell: true });
if ((r.status ?? 1) !== 0) {
  console.error(`
============================================================================
 MIGRATION FAILED against database host: ${host}

 If the error above was P3005 ("The database schema is not empty"), this
 database already contains tables that were NOT created by this store
 (for example another app's data). The store needs its OWN EMPTY database.

 Fix: create a NEW empty database (e.g. a new Neon project), connect THAT one
 to this Vercel project (remove the old connection first), then Redeploy.
 Do not baseline or reset a database that holds someone else's data.
============================================================================
`);
}
process.exit(r.status ?? 1);
