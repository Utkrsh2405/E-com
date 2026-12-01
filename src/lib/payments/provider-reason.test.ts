import test from "node:test";
import assert from "node:assert/strict";
import { providerReason } from "./util";

test("reads Razorpay error.description", () => {
  assert.equal(providerReason({ error: { code: "BAD_REQUEST_ERROR", description: "Authentication failed" } }), "Authentication failed");
});
test("reads Stripe error.message and Cashfree message", () => {
  assert.equal(providerReason({ error: { message: "Invalid API Key provided" } }), "Invalid API Key provided");
  assert.equal(providerReason({ message: "order_amount invalid" }), "order_amount invalid");
});
test("falls back to the error code, and to empty for unknown shapes", () => {
  assert.equal(providerReason({ error: { code: "BAD_REQUEST_ERROR" } }), "BAD_REQUEST_ERROR");
  assert.equal(providerReason(null), "");
  assert.equal(providerReason("oops"), "");
  assert.equal(providerReason({}), "");
});
test("redacts key-like tokens, strips control characters and caps length", () => {
  const out = providerReason({ error: { description: "Invalid key rzp_live_ABCDEFGHIJKLMNOPQRSTUVWX\nbad\u0000x" } });
  assert.ok(!out.includes("ABCDEFGHIJKLMNOPQRSTUVWX"));
  assert.ok(out.includes("[redacted]"));
  assert.ok(!/[\u0000-\u001f]/.test(out));
  assert.ok(providerReason({ message: "a ".repeat(500) }).length <= 160);
});
