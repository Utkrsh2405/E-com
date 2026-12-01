import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlockedIp, validateWebhookUrl } from "./ssrf";

test("blocks private, loopback, link-local and metadata IPv4", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "224.0.0.1", "255.255.255.255"]) {
    assert.equal(isBlockedIp(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "172.32.0.1", "1.1.1.1", "203.0.114.1"]) assert.equal(isBlockedIp(ip), false, ip);
});

test("blocks private IPv6 and IPv4-mapped forms", () => {
  for (const ip of ["::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:a9fe:a9fe", "[::1]", "64:ff9b::7f00:1", "ff02::1", "2002:7f00:1::"]) {
    assert.equal(isBlockedIp(ip), true, ip);
  }
  assert.equal(isBlockedIp("2606:4700:4700::1111"), false);
  assert.equal(isBlockedIp("::ffff:8.8.8.8"), false);
});

test("unparseable input is blocked", () => {
  assert.equal(isBlockedIp("not-an-ip"), true);
  assert.equal(isBlockedIp(""), true);
});

test("accepts normal https URLs", () => {
  assert.equal(validateWebhookUrl("https://hooks.example.com/path?x=1").ok, true);
  assert.equal(validateWebhookUrl("https://example.com:8443/x").ok, true);
  assert.equal(validateWebhookUrl("https://example.com:443/x").ok, true);
});

test("rejects http, credentials, odd ports, internal hosts", () => {
  const bad = [
    "http://example.com/",
    "ftp://example.com/",
    "https://user:pw@example.com/",
    "https://example.com:8080/",
    "https://example.com:22/",
    "https://localhost/",
    "https://foo.localhost/",
    "https://intranet/",
    "https://db.internal/",
    "https://127.0.0.1/",
    "https://2130706433/", // decimal loopback, normalised by the URL parser
    "https://0x7f.1/",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/",
    "https://[::ffff:127.0.0.1]/",
    "https://10.0.0.5/",
    "javascript:alert(1)",
    "",
    "not a url",
  ];
  for (const u of bad) assert.equal(validateWebhookUrl(u).ok, false, u);
});

test("allowLocal permits http localhost only", () => {
  assert.equal(validateWebhookUrl("http://localhost:3001/hook", { allowLocal: true }).ok, true);
  assert.equal(validateWebhookUrl("http://127.0.0.1:3001/hook", { allowLocal: true }).ok, true);
  assert.equal(validateWebhookUrl("http://example.com/", { allowLocal: true }).ok, false);
  assert.equal(validateWebhookUrl("http://10.0.0.1/", { allowLocal: true }).ok, false);
  assert.equal(validateWebhookUrl("http://169.254.169.254/", { allowLocal: true }).ok, false);
  assert.equal(validateWebhookUrl("http://localhost/", { allowLocal: false }).ok, false);
});
