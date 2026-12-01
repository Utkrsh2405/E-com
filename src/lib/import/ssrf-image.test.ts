import test from "node:test";
import assert from "node:assert/strict";
import { ImageFetchError, downloadImage, mapPool, resolvePublic } from "./fetch-image";

// These cases never open a network connection: validation rejects the URL before any DNS/socket work.
test("downloadImage refuses http, private/metadata IPs, credentials, odd ports and localhost", async () => {
  for (const url of [
    "http://example.com/a.png",
    "https://127.0.0.1/a.png",
    "https://169.254.169.254/latest/meta-data/",
    "https://10.0.0.5/a.png",
    "https://[::1]/a.png",
    "https://[::ffff:127.0.0.1]/a.png",
    "https://user:pw@example.com/a.png",
    "https://example.com:8080/a.png",
    "https://localhost/a.png",
    "https://intranet.internal/a.png",
    "file:///etc/passwd",
    "ftp://example.com/a.png",
    "not a url",
  ]) {
    await assert.rejects(downloadImage(url), ImageFetchError, url);
  }
});

test("resolvePublic blocks private IP literals", async () => {
  await assert.rejects(resolvePublic("192.168.1.10"), ImageFetchError);
  await assert.rejects(resolvePublic("::1"), ImageFetchError);
  assert.deepEqual(await resolvePublic("8.8.8.8"), { address: "8.8.8.8", family: 4 });
});

test("mapPool bounds concurrency and reports per-item failures", async () => {
  let active = 0;
  let peak = 0;
  const res = await mapPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    if (n === 4) throw new ImageFetchError("boom");
    return n * 2;
  });
  assert.ok(peak <= 3);
  assert.deepEqual(res[0], { ok: true, value: 2 });
  assert.deepEqual(res[3], { ok: false, error: "boom" });
  assert.equal(res.length, 7);
});
