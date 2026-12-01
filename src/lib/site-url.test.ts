import test from "node:test";
import assert from "node:assert/strict";
import { resolveSiteUrl } from "./site-url";
import { validateRequiredEnv } from "./env";

test("site url precedence", () => {
  assert.equal(resolveSiteUrl({}), "http://localhost:3000");
  assert.equal(resolveSiteUrl({ VERCEL_URL: "a.vercel.app" }), "https://a.vercel.app");
  assert.equal(resolveSiteUrl({ VERCEL_URL: "a.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "shop.com" }), "https://shop.com");
  assert.equal(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://x.com//", VERCEL_URL: "a" }), "https://x.com");
});

test("env validation", () => {
  const good = { DATABASE_URL: "postgres://x", AUTH_SECRET: "a".repeat(20), ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64") };
  assert.deepEqual(validateRequiredEnv(good), []);
  assert.equal(validateRequiredEnv({ ...good, ENCRYPTION_KEY: "short" }).length, 1);
  assert.equal(validateRequiredEnv({}).length, 3);
  assert.deepEqual(validateRequiredEnv({ ...good, DATABASE_URL: undefined, POSTGRES_URL: "postgres://y" }), []);
});
