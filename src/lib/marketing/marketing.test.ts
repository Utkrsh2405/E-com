import test from "node:test";
import assert from "node:assert/strict";
import { matchRules, parseRules, type CrossSellRule } from "./crosssell-core";
import { addSubscriber, markUnsubscribed, MAX_SUBSCRIBERS, parseSubscribers, type Subscriber } from "./subscribers-core";
import { fillTemplate, freeShippingProgress } from "./format";
import { marketingConfigSchema } from "./config";

const rule = (o: Partial<CrossSellRule>): CrossSellRule => ({ id: "r", name: "", enabled: true, whenProductIds: ["a"], suggestProductIds: ["b"], priority: 100, ...o });

test("cross-sell matches by trigger, never suggests cart items, orders by priority, dedupes", () => {
  const rules = [rule({ id: "1", priority: 200, suggestProductIds: ["c", "b"] }), rule({ id: "2", priority: 10, suggestProductIds: ["d", "c"] }), rule({ id: "3", whenProductIds: ["zzz"], suggestProductIds: ["x"] })];
  assert.deepEqual(matchRules(rules, ["a"]), ["d", "c", "b"]);
  assert.deepEqual(matchRules(rules, ["a", "c"]), ["d", "b"]);
  assert.deepEqual(matchRules(rules, ["nothing"]), []);
  assert.deepEqual(matchRules([rule({ enabled: false })], ["a"]), []);
  assert.deepEqual(matchRules(rules, ["a"], 2), ["d", "c"]);
});

test("parseRules drops invalid rows instead of throwing", () => {
  const out = parseRules([rule({}), { id: "bad id!", whenProductIds: [], suggestProductIds: [] }, null, "x"]);
  assert.equal(out.length, 1);
  assert.deepEqual(parseRules("nope"), []);
});

test("subscribers dedupe case-insensitively, validate and cap", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  let r = addSubscriber([], " Foo@Bar.com ", "popup", now);
  assert.equal(r.added, true);
  assert.equal(r.list[0].email, "foo@bar.com");
  r = addSubscriber(r.list, "FOO@bar.com", "popup", now);
  assert.deepEqual([r.added, r.reason], [false, "duplicate"]);
  assert.equal(addSubscriber([], "bad", "popup", now).reason, "invalid");
  assert.equal(addSubscriber([], "a@b.co\r\nX: y", "popup", now).reason, "invalid");
  const full: Subscriber[] = Array.from({ length: MAX_SUBSCRIBERS }, (_, i) => ({ email: `u${i}@x.co`, at: "", source: "popup" }));
  assert.equal(addSubscriber(full, "new@x.co", "popup", now).reason, "full");
});

test("unsubscribe marks once and a later signup does not resurrect it", () => {
  const now = new Date();
  const list = addSubscriber([], "a@b.co", "popup", now).list;
  const u = markUnsubscribed(list, "A@B.CO");
  assert.equal(u.changed, true);
  assert.equal(markUnsubscribed(u.list, "a@b.co").changed, false);
  assert.equal(addSubscriber(u.list, "a@b.co", "popup", now).added, false);
  assert.deepEqual(parseSubscribers([{ email: "x" }, { email: "ok@y.co", at: "t", source: "s", unsubscribed: true }]), [{ email: "ok@y.co", at: "t", source: "s", unsubscribed: true }]);
});

test("free-shipping progress", () => {
  assert.equal(freeShippingProgress(0, 1000)?.pct, 0);
  assert.deepEqual(freeShippingProgress(250, 1000), { remaining: 750, pct: 25, unlocked: false });
  assert.deepEqual(freeShippingProgress(1500, 1000), { remaining: 0, pct: 100, unlocked: true });
  assert.equal(freeShippingProgress(10, 0), null);
  assert.equal(freeShippingProgress(NaN, 100), null);
});

test("fillTemplate only swaps known placeholders", () => {
  assert.equal(fillTemplate("Use {code} for {x}", { code: "ABC" }), "Use ABC for {x}");
});

test("marketing config schema: defaults, link safety, code normalisation", () => {
  const d = marketingConfigSchema.parse({});
  assert.equal(d.popup.enabled, false);
  assert.equal(marketingConfigSchema.safeParse({ reminderBar: { href: "javascript:alert(1)" } }).success, false);
  assert.equal(marketingConfigSchema.safeParse({ reminderBar: { href: "//evil.test" } }).success, false);
  assert.equal(marketingConfigSchema.safeParse({ reminderBar: { href: "/collections/sale" } }).success, true);
  assert.equal(marketingConfigSchema.parse({ reminderBar: { code: " save10 " } }).reminderBar.code, "SAVE10");
  assert.equal(marketingConfigSchema.safeParse({ popup: { delaySec: 0 } }).success, false);
});
