import assert from "node:assert/strict";
import { test } from "node:test";
import { countryFromGeoHeaders, regionsFromAcceptLanguage } from "./detect";

test("geo headers: priority order and validation", () => {
  const h = (m: Record<string, string>) => (n: string) => m[n] ?? null;
  assert.equal(countryFromGeoHeaders(h({ "cf-ipcountry": "us" })), "US");
  assert.equal(countryFromGeoHeaders(h({ "cf-ipcountry": "XX", "x-vercel-ip-country": "DE" })), "DE");
  assert.equal(countryFromGeoHeaders(h({ "cf-ipcountry": "T1" })), null);
  assert.equal(countryFromGeoHeaders(h({ "x-country": "in" })), "IN");
  assert.equal(countryFromGeoHeaders(h({ "x-country": "<script>" })), null);
  assert.equal(countryFromGeoHeaders(h({})), null);
});

test("accept-language regions", () => {
  assert.deepEqual(regionsFromAcceptLanguage("en-IN,hi;q=0.8,en-US;q=0.5"), ["IN", "US"]);
  assert.deepEqual(regionsFromAcceptLanguage("en;q=0.9,fr-CA;q=1"), ["CA"]);
  assert.deepEqual(regionsFromAcceptLanguage("zh-Hant-TW"), ["TW"]);
  assert.deepEqual(regionsFromAcceptLanguage("en-US;q=0"), []);
  assert.deepEqual(regionsFromAcceptLanguage("*"), []);
  assert.deepEqual(regionsFromAcceptLanguage(null), []);
  assert.deepEqual(regionsFromAcceptLanguage("x".repeat(600)), []);
});
