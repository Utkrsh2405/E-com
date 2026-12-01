import test from "node:test";
import assert from "node:assert/strict";
import { originFromHeaders } from "./request-origin";

const h = (m: Record<string, string>) => (n: string) => m[n] ?? null;

test("uses forwarded host and proto (Vercel)", () => {
  assert.equal(originFromHeaders(h({ "x-forwarded-host": "shop.vercel.app", "x-forwarded-proto": "https" })), "https://shop.vercel.app");
});
test("prefers x-forwarded-host over host and takes the first of a list", () => {
  assert.equal(originFromHeaders(h({ "x-forwarded-host": "a.com, b.com", host: "internal" })), "https://a.com");
});
test("defaults to https for public hosts and http for localhost", () => {
  assert.equal(originFromHeaders(h({ host: "store.example.com" })), "https://store.example.com");
  assert.equal(originFromHeaders(h({ host: "localhost:3000" })), "http://localhost:3000");
});
test("rejects missing or malformed hosts", () => {
  assert.equal(originFromHeaders(h({})), null);
  assert.equal(originFromHeaders(h({ host: "evil.com/path" })), null);
  assert.equal(originFromHeaders(h({ host: "a b.com" })), null);
  assert.equal(originFromHeaders(h({ host: "x.com@evil.com" })), null);
  assert.equal(originFromHeaders(h({ host: "<script>" })), null);
});
test("ignores an invalid forwarded proto", () => {
  assert.equal(originFromHeaders(h({ host: "x.com", "x-forwarded-proto": "javascript" })), "https://x.com");
});
