// Pure helpers for scripts/check-env.mjs (testable, no I/O).
import { randomBytes } from "node:crypto";

export const isKey32 = (v) => {
  if (!v) return false;
  try {
    return Buffer.from(v, "base64").length === 32;
  } catch {
    return false;
  }
};

const has = (e, k) => !!e[k]?.trim();
const any = (e, ...ks) => ks.some((k) => has(e, k));

/** Returns [{ name, required, ok, hint }] */
export function evaluateEnv(e) {
  return [
    { name: "DATABASE_URL", required: true, ok: any(e, "DATABASE_URL", "POSTGRES_PRISMA_URL", "POSTGRES_URL"), hint: "Postgres connection string (Neon/Vercel Postgres/Supabase)" },
    { name: "AUTH_SECRET", required: true, ok: has(e, "AUTH_SECRET") && e.AUTH_SECRET.length >= 16, hint: "random string, 16+ chars" },
    { name: "ENCRYPTION_KEY", required: true, ok: isKey32(e.ENCRYPTION_KEY), hint: "32 random bytes, base64" },
    { name: "Site URL", required: true, ok: any(e, "NEXT_PUBLIC_SITE_URL", "VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL"), hint: "NEXT_PUBLIC_SITE_URL (Vercel sets a fallback automatically)" },
    { name: "File storage", required: true, ok: has(e, "BLOB_READ_WRITE_TOKEN") || (has(e, "S3_BUCKET") && has(e, "S3_REGION")), hint: "BLOB_READ_WRITE_TOKEN (Vercel Blob) or S3_*" },
    { name: "CRON_SECRET", required: false, ok: has(e, "CRON_SECRET"), hint: "needed for scheduled jobs (recommended)" },
    { name: "SETUP_TOKEN", required: false, ok: has(e, "SETUP_TOKEN"), hint: "protects the first-run /setup page" },
    { name: "Redis (Upstash/KV)", required: false, ok: (has(e, "UPSTASH_REDIS_REST_URL") && has(e, "UPSTASH_REDIS_REST_TOKEN")) || (has(e, "KV_REST_API_URL") && has(e, "KV_REST_API_TOKEN")), hint: "shared rate limits and live analytics" },
    { name: "Google login", required: false, ok: has(e, "AUTH_GOOGLE_ID") && has(e, "AUTH_GOOGLE_SECRET"), hint: "AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET" },
  ];
}

export const missingRequired = (items) => items.filter((i) => i.required && !i.ok);

export const generateSecrets = () => ({
  AUTH_SECRET: randomBytes(32).toString("base64"),
  ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  CRON_SECRET: randomBytes(24).toString("hex"),
  SETUP_TOKEN: randomBytes(16).toString("hex"),
});
