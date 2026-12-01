import { z } from "zod";

const nonEmpty = z.string().trim().min(1);
const key32 = z.string().refine((v) => {
  try {
    return Buffer.from(v, "base64").length === 32;
  } catch {
    return false;
  }
}, "must be 32 random bytes, base64-encoded (run: npm run deploy:check -- --generate)");

/** Variables the app cannot run without. */
export const requiredSchema = z.object({
  DATABASE_URL: nonEmpty,
  AUTH_SECRET: z.string().min(16, "must be at least 16 characters"),
  ENCRYPTION_KEY: key32,
});

/** Variables that enable extra features. */
export const optionalSchema = z.object({
  CRON_SECRET: z.string().min(16).optional(),
  SETUP_TOKEN: z.string().min(8).optional(),
  NEXT_PUBLIC_SITE_URL: z.string().url().optional(),
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  AUTH_GOOGLE_ID: z.string().optional(),
  AUTH_GOOGLE_SECRET: z.string().optional(),
});

type Env = Record<string, string | undefined>;
const clean = (env: Env): Env => Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v.trim() !== ""));

/** Human-readable problems with REQUIRED env vars (empty = ok). Never includes values. */
export function validateRequiredEnv(env: Env = process.env): string[] {
  const e = { ...clean(env) };
  e.DATABASE_URL ??= e.POSTGRES_PRISMA_URL ?? e.POSTGRES_URL;
  const r = requiredSchema.safeParse(e);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
}

/** Validated env; throws a friendly error listing what is missing. */
export function getEnv(env: Env = process.env) {
  const problems = validateRequiredEnv(env);
  if (problems.length) throw new Error(`Missing or invalid environment variables:\n - ${problems.join("\n - ")}\nSee DEPLOY.md.`);
  return { ...optionalSchema.partial().safeParse(clean(env)).data };
}
