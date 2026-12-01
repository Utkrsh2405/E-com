import test from "node:test";
import assert from "node:assert/strict";
import { filtersToQuery, orderWhere, parseOrderFilters } from "./filters";

test("parse sanitises hostile input", () => {
  const f = parseOrderFilters({ status: "drop", from: "2024-13-99x", currency: "usd;--", page: "-4", q: "  a ", payment: "RazorPay!" });
  assert.equal(f.status, "");
  assert.equal(f.from, "");
  assert.equal(f.currency, "USD");
  assert.equal(f.page, 1);
  assert.equal(f.q, "a");
  assert.equal(f.payment, "razorpay");
});

test("drafts excluded unless asked", () => {
  const w = JSON.stringify(orderWhere(parseOrderFilters({}), { canSeeCustomer: true }));
  assert.match(w, /"not":"DRAFT"/);
  const d = JSON.stringify(orderWhere(parseOrderFilters({ status: "DRAFT" }), { canSeeCustomer: true }));
  assert.doesNotMatch(d, /"not":"DRAFT"/);
});

test("customer fields only searchable with customers:read", () => {
  const withC = JSON.stringify(orderWhere(parseOrderFilters({ q: "a@b.c" }), { canSeeCustomer: true }));
  const without = JSON.stringify(orderWhere(parseOrderFilters({ q: "a@b.c" }), { canSeeCustomer: false }));
  assert.match(withC, /customer/);
  assert.doesNotMatch(without, /customer/);
});

test("numeric search matches order number", () => {
  assert.match(JSON.stringify(orderWhere(parseOrderFilters({ q: "#1042" }), { canSeeCustomer: false })), /"number":1042/);
});

test("filtersToQuery omits empties and page", () => {
  assert.equal(filtersToQuery({ q: "x", status: "", page: 3 }), "q=x");
});
