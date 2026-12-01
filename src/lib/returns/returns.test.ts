import test from "node:test";
import assert from "node:assert/strict";
import {
  canMove, checkEligibility, isWithinReturnWindow, parseReturnWindowDays, remainingQuantities, returnBaseDate, suggestedRefund, validateSelection,
} from "./eligibility";
import { emailMatches, LOOKUP_FAILED, parseOrderNumber, verifyOrderLookup } from "./lookup";

const DAY = 86_400_000;
const now = new Date("2026-06-30T12:00:00Z");

test("window days setting parsing", () => {
  assert.equal(parseReturnWindowDays(undefined), 14);
  assert.equal(parseReturnWindowDays({ returnWindowDays: 30 }), 30);
  assert.equal(parseReturnWindowDays({ returnWindowDays: -3 }), 0);
  assert.equal(parseReturnWindowDays({ returnWindowDays: 9999 }), 365);
  assert.equal(parseReturnWindowDays({ returnWindowDays: "x" }), 14);
});

test("window boundary is inclusive and 0 disables returns", () => {
  const base = new Date(now.getTime() - 14 * DAY);
  assert.equal(isWithinReturnWindow(base, 14, now), true);
  assert.equal(isWithinReturnWindow(new Date(base.getTime() - 1), 14, now), false);
  assert.equal(isWithinReturnWindow(now, 0, now), false);
});

test("base date uses fulfilled timestamp when present", () => {
  const fulfilled = new Date(now.getTime() - 3 * DAY).toISOString();
  const o = { status: "FULFILLED", createdAt: new Date(now.getTime() - 60 * DAY), updatedAt: now, timeline: [{ at: fulfilled, by: null, type: "status", text: "Status changed from PAID to FULFILLED" }] };
  assert.equal(returnBaseDate(o).toISOString(), fulfilled);
  assert.equal(checkEligibility(o, 14, 1, now).ok, true);
});

test("eligibility rejects wrong status, expired window, nothing left", () => {
  const base = { createdAt: new Date(now.getTime() - 2 * DAY), updatedAt: now, timeline: [] };
  assert.deepEqual(checkEligibility({ ...base, status: "PENDING" }, 14, 1, now), { ok: false, reason: "status" });
  assert.deepEqual(checkEligibility({ ...base, status: "CANCELLED" }, 14, 1, now), { ok: false, reason: "status" });
  assert.deepEqual(checkEligibility({ ...base, status: "PAID", createdAt: new Date(now.getTime() - 40 * DAY) }, 14, 1, now), { ok: false, reason: "window" });
  assert.deepEqual(checkEligibility({ ...base, status: "PAID" }, 14, 0, now), { ok: false, reason: "nothing_left" });
});

test("remaining quantities ignore rejected returns and cap selection", () => {
  const items = [{ id: "a", quantity: 3 }, { id: "b", quantity: 1 }];
  const rem = remainingQuantities(items, [
    { status: "REQUESTED", items: [{ orderItemId: "a", quantity: 2 }] },
    { status: "REJECTED", items: [{ orderItemId: "b", quantity: 1 }] },
  ]);
  assert.equal(rem.get("a"), 1);
  assert.equal(rem.get("b"), 1);
  assert.equal(validateSelection([{ orderItemId: "a", quantity: 2 }], rem).ok, false);
  assert.equal(validateSelection([{ orderItemId: "zzz", quantity: 1 }], rem).ok, false);
  assert.equal(validateSelection([], rem).ok, false);
  assert.equal(validateSelection([{ orderItemId: "a", quantity: 1 }, { orderItemId: "a", quantity: 1 }], rem).ok, false);
  assert.equal(validateSelection([{ orderItemId: "a", quantity: 1 }, { orderItemId: "b", quantity: 1 }], rem).ok, true);
});

test("suggested refund is discount-adjusted and never above gross", () => {
  const oi = [{ id: "a", pricePaise: 10_000 }];
  assert.equal(suggestedRefund([{ orderItemId: "a", quantity: 1 }], oi, { subtotalPaise: 20_000, discountPaise: 0 }), 10_000);
  assert.equal(suggestedRefund([{ orderItemId: "a", quantity: 1 }], oi, { subtotalPaise: 20_000, discountPaise: 5_000 }), 7_500);
  assert.equal(suggestedRefund([{ orderItemId: "a", quantity: 1 }], oi, { subtotalPaise: 20_000, discountPaise: 99_999 }), 0);
});

test("status machine", () => {
  assert.equal(canMove("REQUESTED", "APPROVED"), true);
  assert.equal(canMove("REQUESTED", "REFUNDED"), false);
  assert.equal(canMove("REJECTED", "APPROVED"), false);
  assert.equal(canMove("RECEIVED", "REFUNDED"), true);
});

test("emailMatches is case-insensitive and exact", () => {
  assert.equal(emailMatches("A@B.com", "a@b.COM "), true);
  assert.equal(emailMatches("a@b.com", "a@b.co"), false);
});

test("lookup: IDOR - order number alone or wrong email reveals nothing and errors are identical", async () => {
  const load = async (n: number) => (n === 1001 ? { id: "ord1", customerEmail: "owner@example.com" } : null);
  const good = await verifyOrderLookup(load, "#1001", "Owner@Example.com");
  assert.deepEqual(good, { ok: true, orderId: "ord1" });
  const wrongEmail = await verifyOrderLookup(load, "1001", "attacker@example.com");
  const missingOrder = await verifyOrderLookup(load, "9999", "owner@example.com");
  const blankEmail = await verifyOrderLookup(load, "1001", "");
  const badNumber = await verifyOrderLookup(load, "1001 OR 1=1", "owner@example.com");
  for (const r of [wrongEmail, missingOrder, blankEmail, badNumber]) assert.deepEqual(r, { ok: false, error: LOOKUP_FAILED });
});

test("lookup: guest order with no email cannot be matched by a placeholder email", async () => {
  const load = async () => ({ id: "x", customerEmail: null });
  assert.equal((await verifyOrderLookup(load, "5", "no-order@invalid.invalid")).ok, false);
});

test("parseOrderNumber", () => {
  assert.equal(parseOrderNumber("#12"), 12);
  assert.equal(parseOrderNumber("0"), null);
  assert.equal(parseOrderNumber("1e3"), null);
  assert.equal(parseOrderNumber("12345678901"), null);
});
