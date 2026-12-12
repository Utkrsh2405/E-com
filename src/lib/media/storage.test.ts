import test from "node:test";
import assert from "node:assert/strict";
import { isOwnPublicUrl, publicUrlPrefixes, resolveDriverName, isConfigured } from "./config";
import { awsUriEncode, canonicalQuery, sha256Hex, signV4 } from "./sigv4";
import { s3ConfigFromEnv, s3ObjectTarget } from "./s3";
import { blobStoreId } from "./blob";
import { cloudinaryConfigFromEnv, cloudinaryDeliveryUrl, cloudinaryPublicId, cloudinarySignature, isValidCloudName } from "./cloudinary";

const KEY = "AKIAIOSFODNN7EXAMPLE";
const SECRET = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";

// AWS docs: "Example: GET Object" and "Example: PUT Object" (Signature Calculations for the Authorization Header).
test("sigv4: AWS GET object (range) vector", () => {
  const r = signV4({
    method: "GET",
    path: "/test.txt",
    headers: {
      host: "examplebucket.s3.amazonaws.com",
      range: "bytes=0-9",
      "x-amz-content-sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "x-amz-date": "20130524T000000Z",
    },
    payloadHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    accessKeyId: KEY,
    secretAccessKey: SECRET,
    region: "us-east-1",
    service: "s3",
    amzDate: "20130524T000000Z",
  });
  assert.equal(r.signature, "f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41");
  assert.equal(r.signedHeaders, "host;range;x-amz-content-sha256;x-amz-date");
});

test("sigv4: AWS PUT object vector (special char key)", () => {
  const payloadHash = sha256Hex("Welcome to Amazon S3.");
  assert.equal(payloadHash, "44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072");
  const r = signV4({
    method: "PUT",
    path: "/test$file.text",
    headers: {
      date: "Fri, 24 May 2013 00:00:00 GMT",
      host: "examplebucket.s3.amazonaws.com",
      "x-amz-date": "20130524T000000Z",
      "x-amz-storage-class": "REDUCED_REDUNDANCY",
      "x-amz-content-sha256": payloadHash,
    },
    payloadHash,
    accessKeyId: KEY,
    secretAccessKey: SECRET,
    region: "us-east-1",
    service: "s3",
    amzDate: "20130524T000000Z",
  });
  assert.equal(r.signature, "98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd");
});

test("sigv4: encoding edge cases", () => {
  assert.equal(awsUriEncode("a b/ü!'()*"), "a%20b%2F%C3%BC%21%27%28%29%2A");
  assert.equal(canonicalQuery({ b: "2", a: "x y", "a b": "1" }), "a=x%20y&a%20b=1&b=2");
  const r = signV4({
    method: "PUT", path: "/my dir/é.png", headers: { host: "h", "x-amz-date": "20130524T000000Z" }, payloadHash: "x",
    accessKeyId: KEY, secretAccessKey: SECRET, region: "auto", service: "s3", amzDate: "20130524T000000Z",
  });
  assert.match(r.canonicalRequest, /^PUT\n\/my%20dir\/%C3%A9\.png\n\n/);
});

test("s3 targets: path-style vs virtual-hosted, encoded url", () => {
  const base = { region: "auto", bucket: "b", accessKeyId: "a", secretAccessKey: "s" };
  const path = s3ObjectTarget({ ...base, endpoint: "https://acct.r2.cloudflarestorage.com", forcePathStyle: true }, "x/a b.png");
  assert.equal(path.url, "https://acct.r2.cloudflarestorage.com/b/x/a%20b.png");
  const virt = s3ObjectTarget({ ...base, region: "eu-west-1", forcePathStyle: false }, "k.png");
  assert.equal(virt.url, "https://b.s3.eu-west-1.amazonaws.com/k.png");
  assert.equal(virt.host, "b.s3.eu-west-1.amazonaws.com");
});

const S3ENV = { S3_BUCKET: "b", S3_ACCESS_KEY_ID: "a", S3_SECRET_ACCESS_KEY: "s" };
const TOKEN = "vercel_blob_rw_AbC123_secretpart";

test("driver selection", () => {
  assert.equal(resolveDriverName({}), "local");
  assert.equal(resolveDriverName({ NODE_ENV: "production" }), null);
  assert.equal(resolveDriverName({ VERCEL: "1" }), null);
  assert.equal(resolveDriverName({ NODE_ENV: "production", BLOB_READ_WRITE_TOKEN: TOKEN }), "blob");
  assert.equal(resolveDriverName({ NODE_ENV: "production", ...S3ENV }), "s3");
  assert.equal(resolveDriverName({ BLOB_READ_WRITE_TOKEN: TOKEN, ...S3ENV }), "blob");
  assert.equal(resolveDriverName({ STORAGE_DRIVER: "s3", BLOB_READ_WRITE_TOKEN: TOKEN, ...S3ENV }), "s3");
  assert.equal(resolveDriverName({ STORAGE_DRIVER: "local", NODE_ENV: "production" }), null);
  assert.equal(resolveDriverName({ STORAGE_DRIVER: "local" }), "local");
  assert.equal(isConfigured({ STORAGE_DRIVER: "blob", NODE_ENV: "production" }), false);
  assert.equal(isConfigured({ STORAGE_DRIVER: "s3", NODE_ENV: "production" }), false);
  assert.equal(isConfigured({ NODE_ENV: "production" }), false);
  assert.equal(s3ConfigFromEnv({ S3_BUCKET: "b" }), null);
});

test("blob store id parsing", () => {
  assert.equal(blobStoreId(TOKEN), "abc123");
  assert.equal(blobStoreId("nope"), null);
});

test("public URL allow-list", () => {
  const env = { BLOB_READ_WRITE_TOKEN: TOKEN, S3_PUBLIC_URL: "https://cdn.example.com/", ...S3ENV };
  assert.ok(publicUrlPrefixes(env).includes("https://abc123.public.blob.vercel-storage.com/"));
  assert.ok(isOwnPublicUrl("/uploads/avatars/a.png", env));
  assert.ok(isOwnPublicUrl("https://abc123.public.blob.vercel-storage.com/avatars/a.png", env));
  assert.ok(isOwnPublicUrl("https://cdn.example.com/avatars/a.png", env));
  assert.ok(!isOwnPublicUrl("https://evil.example/avatars/a.png", env));
  assert.ok(!isOwnPublicUrl("https://abc123.public.blob.vercel-storage.com.evil.test/a.png", env));
  assert.ok(!isOwnPublicUrl("//evil.test/uploads/a.png", env));
  assert.ok(!isOwnPublicUrl("/uploads/../etc/passwd", env));
  assert.ok(!isOwnPublicUrl(null, env));
  assert.deepEqual(publicUrlPrefixes({}), ["/uploads/"]);
});

import { mergeStorageEnv } from "./merge";
import { normalizePathPrefix, validateStorageUrl } from "./endpoint";

test("mergeStorageEnv: saved S3 settings override env and feed the pure helpers", () => {
  const env = mergeStorageEnv(
    { BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_abc_x", NODE_ENV: "production" },
    { bucket: "b", accessKeyId: "k", secretAccessKey: "s", endpoint: "https://acc.r2.cloudflarestorage.com", publicUrl: "https://cdn.x.com", forcePathStyle: true, pathPrefix: "store/" },
  );
  assert.equal(resolveDriverName(env), "s3");
  assert.equal(isConfigured(env), true);
  assert.equal(s3ConfigFromEnv(env)?.pathPrefix, "store/");
  assert.ok(isOwnPublicUrl("https://cdn.x.com/a.png", env));
  assert.ok(!isOwnPublicUrl("https://evil.com/a.png", env));
});

test("mergeStorageEnv: no saved settings keeps env; blob token path; incomplete S3 ignored", () => {
  const base = { NODE_ENV: "production", S3_BUCKET: "e", S3_ACCESS_KEY_ID: "k", S3_SECRET_ACCESS_KEY: "s" };
  assert.equal(mergeStorageEnv(base, null), base);
  assert.equal(resolveDriverName(mergeStorageEnv({ NODE_ENV: "production" }, { blobToken: "vercel_blob_rw_abc_x" })), "blob");
  assert.equal(mergeStorageEnv(base, { bucket: "b" }).S3_BUCKET, "e");
});

test("validateStorageUrl: https only, no creds, no private hosts in production", () => {
  const prod = { production: true };
  assert.deepEqual(validateStorageUrl("https://a.r2.cloudflarestorage.com/", prod), { ok: true, value: "https://a.r2.cloudflarestorage.com" });
  assert.equal(validateStorageUrl("http://example.com", prod).ok, false);
  assert.equal(validateStorageUrl("https://u:p@example.com", prod).ok, false);
  assert.equal(validateStorageUrl("https://169.254.169.254", prod).ok, false);
  assert.equal(validateStorageUrl("https://10.0.0.5", prod).ok, false);
  assert.equal(validateStorageUrl("https://localhost:9000", prod).ok, false);
  assert.equal(validateStorageUrl("ftp://example.com", prod).ok, false);
});

test("validateStorageUrl: http localhost allowed only outside production", () => {
  assert.equal(validateStorageUrl("http://localhost:9000", { production: false }).ok, true);
  assert.equal(validateStorageUrl("http://127.0.0.1:9000", { production: false }).ok, true);
  assert.equal(validateStorageUrl("http://example.com", { production: false }).ok, false);
  assert.equal(validateStorageUrl("http://localhost:9000", { production: true }).ok, false);
});

test("normalizePathPrefix", () => {
  assert.deepEqual(normalizePathPrefix(" /store/media/ "), { ok: true, value: "store/media/" });
  assert.deepEqual(normalizePathPrefix(""), { ok: true, value: "" });
  assert.equal(normalizePathPrefix("a/../b").ok, false);
});

// Cloudinary docs: "Generating authentication signatures" example (public_id=sample_image, timestamp=1315060510,
// api_secret=abcd) - hash independently verified with `printf '...' | sha1sum`.
test("cloudinary: signature algorithm matches the documented example", () => {
  const sig = cloudinarySignature({ public_id: "sample_image", timestamp: 1315060510 }, "abcd");
  assert.equal(sig, "b4ad47fb4e25c7bf5f92a20089f9db59bc302313");
});

test("cloudinary: params are sorted and empty values are dropped before signing", () => {
  const a = cloudinarySignature({ timestamp: 1, public_id: "x" }, "s");
  const b = cloudinarySignature({ public_id: "x", timestamp: 1 }, "s");
  assert.equal(a, b);
  const c = cloudinarySignature({ public_id: "x", timestamp: 1, folder: "" }, "s");
  assert.equal(a, c);
});

test("cloudinary: isValidCloudName rejects path/query injection attempts", () => {
  assert.ok(isValidCloudName("my-cloud_123"));
  assert.ok(!isValidCloudName(""));
  assert.ok(!isValidCloudName("a/../b"));
  assert.ok(!isValidCloudName("a?x=1"));
  assert.ok(!isValidCloudName("a b"));
  assert.ok(!isValidCloudName("a".repeat(65)));
});

test("cloudinary: public_id and delivery URL building", () => {
  assert.equal(cloudinaryPublicId({}, "avatars/a.png"), "avatars/a");
  assert.equal(cloudinaryPublicId({ folder: "store" }, "avatars/a.png"), "store/avatars/a");
  assert.equal(
    cloudinaryDeliveryUrl({ cloudName: "demo", folder: "store" }, "avatars/a.png"),
    "https://res.cloudinary.com/demo/image/upload/store/avatars/a.png",
  );
});

test("cloudinary: config from env requires all three credentials and a valid cloud name", () => {
  assert.equal(cloudinaryConfigFromEnv({}), null);
  assert.equal(cloudinaryConfigFromEnv({ CLOUDINARY_CLOUD_NAME: "demo" }), null);
  assert.equal(cloudinaryConfigFromEnv({ CLOUDINARY_CLOUD_NAME: "a/b", CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" }), null);
  assert.deepEqual(cloudinaryConfigFromEnv({ CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" }), {
    cloudName: "demo",
    apiKey: "k",
    apiSecret: "s",
    folder: undefined,
  });
});

test("cloudinary: driver selection, public URL allow-list and merge", () => {
  const env = { CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" };
  assert.equal(resolveDriverName(env), "cloudinary");
  assert.equal(isConfigured(env), true);
  assert.ok(publicUrlPrefixes(env).includes("https://res.cloudinary.com/demo/image/upload/"));
  assert.ok(isOwnPublicUrl("https://res.cloudinary.com/demo/image/upload/avatars/a.png", env));
  assert.ok(!isOwnPublicUrl("https://res.cloudinary.com/evil/image/upload/a.png", env));

  const merged = mergeStorageEnv({}, { cloudName: "demo", apiKey: "k", apiSecret: "s", folder: "store" });
  assert.equal(merged.STORAGE_DRIVER, "cloudinary");
  assert.equal(merged.CLOUDINARY_FOLDER, "store");
});
