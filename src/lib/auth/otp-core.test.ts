import test from "node:test";
import assert from "node:assert/strict";
import {
  OTP_MAX_ATTEMPTS, checkOtp, constantTimeEqualHex, derivePepper, generateOtpCode, hashOtp, isValidCodeFormat, otpExpiry, resendWaitSeconds,
} from "./otp-core";

const pepper = derivePepper("test-secret");
const now = new Date("2026-01-01T00:00:00Z");

test("codes are 6 digits", () => {
  for (let i = 0; i < 200; i++) assert.match(generateOtpCode(), /^\d{6}$/);
  assert.ok(isValidCodeFormat("012345"));
  assert.ok(!isValidCodeFormat("12345") && !isValidCodeFormat("1234567") && !isValidCodeFormat("12a456"));
});

test("hash is keyed, deterministic and bound to email+purpose", () => {
  const h = hashOtp(pepper, "A@x.com", "LOGIN", "123456");
  assert.equal(h, hashOtp(pepper, "a@x.com ", "LOGIN", "123456"));
  assert.notEqual(h, hashOtp(pepper, "a@x.com", "RESET_PASSWORD", "123456"));
  assert.notEqual(h, hashOtp(pepper, "b@x.com", "LOGIN", "123456"));
  assert.notEqual(h, hashOtp(derivePepper("other"), "a@x.com", "LOGIN", "123456"));
  assert.ok(!h.includes("123456"));
});

test("checkOtp: ok, mismatch, expired, locked, consumed", () => {
  const codeHash = hashOtp(pepper, "a@x.com", "LOGIN", "111111");
  const good = hashOtp(pepper, "a@x.com", "LOGIN", "111111");
  const bad = hashOtp(pepper, "a@x.com", "LOGIN", "222222");
  const row = { codeHash, expiresAt: new Date(now.getTime() + 60_000), attempts: 0, consumedAt: null };
  assert.equal(checkOtp(row, good, now), "ok");
  assert.equal(checkOtp(row, bad, now), "mismatch");
  assert.equal(checkOtp({ ...row, expiresAt: now }, good, now), "expired");
  assert.equal(checkOtp({ ...row, attempts: OTP_MAX_ATTEMPTS }, good, now), "locked");
  assert.equal(checkOtp({ ...row, attempts: OTP_MAX_ATTEMPTS - 1 }, good, now), "ok");
  assert.equal(checkOtp({ ...row, consumedAt: now }, good, now), "consumed");
});

test("constantTimeEqualHex rejects length mismatch and garbage", () => {
  assert.equal(constantTimeEqualHex("ab", "abcd"), false);
  assert.equal(constantTimeEqualHex("", ""), false);
  assert.equal(constantTimeEqualHex("abcd", "abcd"), true);
});

test("otpExpiry clamps ttl to 5-30 minutes", () => {
  assert.equal(otpExpiry(now, 10).getTime() - now.getTime(), 10 * 60_000);
  assert.equal(otpExpiry(now, 1).getTime() - now.getTime(), 5 * 60_000);
  assert.equal(otpExpiry(now, 999).getTime() - now.getTime(), 30 * 60_000);
});

test("resend cooldown counts down with an injected clock", () => {
  assert.equal(resendWaitSeconds(null, now), 0);
  assert.equal(resendWaitSeconds(now, now), 60);
  assert.equal(resendWaitSeconds(now, new Date(now.getTime() + 59_001)), 1);
  assert.equal(resendWaitSeconds(now, new Date(now.getTime() + 60_000)), 0);
});
