import test from "node:test";
import assert from "node:assert/strict";
import { checkoutText } from "./locale";

test("checkout copy includes labels, validation and payment instructions", () => {
  assert.equal(checkoutText("shippingAddress"), "Shipping address");
  assert.equal(checkoutText("invalidPincode"), "Enter a valid 6-digit pincode");
  assert.equal(checkoutText("finishPayment"), "Complete your payment to confirm your order.");
});

test("an unavailable checkout message shows its key", () => {
  // @ts-expect-error Exercise a key absent from the resource at runtime.
  assert.equal(checkoutText("missing"), "[checkout.missing]");
});

test("checkout messages keep formatted values literal and missing placeholders visible", () => {
  assert.equal(checkoutText("summaryCount", { count: 0 }), "Order summary (0)");
  assert.equal(checkoutText("payTotal", { amount: "$12.50" }), "Pay $12.50");
  assert.equal(checkoutText("removeCode", { code: "$&{code}" }), "Remove code $&{code}");
  assert.equal(
    checkoutText("currencyNotice", { market: "Canada" }),
    "Prices for Canada are shown and charged in {currency}.",
  );
});
