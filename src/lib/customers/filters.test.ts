import test from "node:test";
import assert from "node:assert/strict";
import { filtersToQuery, filtersToRules, parseCustomerFilters } from "./filters";

test("parse clamps junk", () => {
  const f = parseCustomerFilters({ sort: "password", consent: "maybe", last: "9", page: "abc", country: "india" });
  assert.equal(f.sort, "newest");
  assert.equal(f.consent, "");
  assert.equal(f.last, "");
  assert.equal(f.page, 1);
  assert.equal(f.country.length, 2);
});

test("filters translate to rules in minor units", () => {
  const f = parseCustomerFilters({ tag: "VIP", spentMin: "50.5", ordersMax: "3", consent: "yes", last: "never", spentMax: "abc" });
  const r = filtersToRules(f);
  assert.deepEqual(r, [
    { field: "tags", op: "has", value: "vip" },
    { field: "spent", op: "gte", value: 5050 },
    { field: "orders", op: "lte", value: 3 },
    { field: "marketing", op: "is", value: true },
    { field: "last_order_days", op: "never", value: 0 },
  ]);
});

test("zero-digit currencies", () => {
  assert.equal(filtersToRules(parseCustomerFilters({ spentMin: "100" }), 0)[0].value, 100);
});

test("query round trip omits defaults", () => {
  assert.equal(filtersToQuery({ q: "a", sort: "newest", page: 4 }), "q=a");
});
