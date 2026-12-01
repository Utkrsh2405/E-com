// Runs `prisma migrate deploy`, skipping with a clear message when no database URL is configured.
import { spawnSync } from "node:child_process";

const url = process.env.DIRECT_URL ?? process.env.POSTGRES_URL_NON_POOLING ?? process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
if (!url) {
  console.warn("\n[deploy] DATABASE_URL is not set: SKIPPING database migrations. Add it in Vercel > Settings > Environment Variables and redeploy.\n");
  process.exit(0);
}
const r = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", shell: true });
process.exit(r.status ?? 1);
