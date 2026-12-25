import assert from "node:assert/strict";
import { test } from "node:test";
import { canCustomerCancel, orderStep } from "./order-rules";

test("only an unpaid, unshipped order can be cancelled by the customer", () => {
  assert.equal(canCustomerCancel("PENDING", 0), true);
  assert.equal(canCustomerCancel("PENDING", 1), false);
  for (const s of ["PAID", "FULFILLED", "CANCELLED", "REFUNDED", "DRAFT"]) assert.equal(canCustomerCancel(s, 0), false, s);
});

test("tracking progress follows order and shipment state", () => {
  assert.equal(orderStep("PENDING", []), 0);
  assert.equal(orderStep("PAID", []), 1);
  assert.equal(orderStep("PAID", ["CREATED"]), 2);
  assert.equal(orderStep("FULFILLED", []), 2);
  assert.equal(orderStep("FULFILLED", ["delivered"]), 3);
  assert.equal(orderStep("CANCELLED", ["CREATED"]), -1);
  assert.equal(orderStep("REFUNDED", []), -1);
});
