import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRedirectUri, CLARITY_ID_RE, clarityLink, GA4_ID_RE, GOOGLE_CLIENT_ID_RE, isValidDomain, metaEventsLink, normalizeSiteUrl, parseDomainList,
} from "./settings-validate";

test("parseDomainList normalizes, dedupes and flags invalid", () => {
  const r = parseDomainList("Acme.com, @shop.acme.co.uk\nacme.com; bad_domain  user@x.com http://x.com localhost");
  assert.deepEqual(r.domains, ["acme.com", "shop.acme.co.uk"]);
  assert.deepEqual(r.invalid, ["bad_domain", "user@x.com", "http://x.com", "localhost"]);
});

test("parseDomainList caps the count", () => {
  const many = Array.from({ length: 60 }, (_, i) => `d${i}.com`).join(",");
  const r = parseDomainList(many, 50);
  assert.equal(r.domains.length, 50);
  assert.ok(r.invalid.length > 0);
});

test("isValidDomain rejects odd input", () => {
  assert.equal(isValidDomain("a.com"), true);
  assert.equal(isValidDomain("-a.com"), false);
  assert.equal(isValidDomain("a..com"), false);
  assert.equal(isValidDomain("a.com/path"), false);
  assert.equal(isValidDomain("a.c"), false);
});

test("id regexes", () => {
  assert.ok(CLARITY_ID_RE.test("abc123xyz9"));
  assert.ok(!CLARITY_ID_RE.test("ABC123xyz9"));
  assert.ok(!CLARITY_ID_RE.test("abc12"));
  assert.ok(!CLARITY_ID_RE.test('abc123");alert(1);//'));
  assert.ok(GA4_ID_RE.test("G-ABCDEF1234"));
  assert.ok(!GA4_ID_RE.test("UA-123456"));
  assert.ok(GOOGLE_CLIENT_ID_RE.test("1234567890-abcdefg.apps.googleusercontent.com"));
  assert.ok(!GOOGLE_CLIENT_ID_RE.test("evil.com"));
});

test("redirect URI builder uses origin only", () => {
  assert.equal(buildRedirectUri("https://shop.example.com/", "google"), "https://shop.example.com/api/auth/callback/google");
  assert.equal(buildRedirectUri("https://shop.example.com/some/path?x=1", "facebook"), "https://shop.example.com/api/auth/callback/facebook");
  assert.equal(buildRedirectUri(undefined, "google"), "http://localhost:3000/api/auth/callback/google");
  assert.equal(normalizeSiteUrl("javascript:alert(1)"), "http://localhost:3000");
  assert.equal(normalizeSiteUrl("not a url"), "http://localhost:3000");
});

test("deep links only for valid ids", () => {
  assert.equal(clarityLink("abc123xyz9"), "https://clarity.microsoft.com/projects/view/abc123xyz9");
  assert.equal(clarityLink("../x"), null);
  assert.equal(metaEventsLink("12345678"), "https://business.facebook.com/events_manager2/list/pixel/12345678");
  assert.equal(metaEventsLink("12a"), null);
});
