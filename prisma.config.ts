import { defineConfig } from "prisma/config";

// dotenv is optional: on Vercel env vars are injected, so a missing package must not crash the build.
try {
  await import("dotenv/config");
} catch {}

// Migrations need a DIRECT (non-pooled) connection on Neon/Supabase.
const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL_UNPOOLED ?? process.env.POSTGRES_URL_NON_POOLING ?? process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url },
});
