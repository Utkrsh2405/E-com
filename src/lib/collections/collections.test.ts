import test from "node:test";
import assert from "node:assert/strict";
import { translateCondition, translateRules } from "./translate";
import { buildRules, isSafeImageUrl, parseMeta, parseRuleSet, ruleSetSchema, conditionSchema, MAX_CONDITIONS, type Condition } from "./rules";
import { moveItem, parsePasteLines, planBulkAdd, planIdAdd, reconcileOrder, sortItems, type SortItem } from "./order";
import { collectionSchema } from "./schema";
import { parseMarkdown } from "./markdown";

const c = (field: Condition["field"], op: Condition["op"], value?: string | number): Condition => ({ field, op, value });

test("translate: text operators are case-insensitive and parameterised (no raw SQL)", () => {
  assert.deepEqual(translateCondition(c("vendor", "eq", "Nike")), { vendor: { equals: "Nike", mode: "insensitive" } });
  assert.deepEqual(translateCondition(c("title", "contains", "shirt")), { title: { contains: "shirt", mode: "insensitive" } });
  assert.deepEqual(translateCondition(c("type", "starts_with", "T-")), { productType: { startsWith: "T-", mode: "insensitive" } });
  // hostile input stays a plain value
  const w = translateCondition(c("title", "eq", "'; DROP TABLE \"Product\"; --"));
  assert.deepEqual(w, { title: { equals: "'; DROP TABLE \"Product\"; --", mode: "insensitive" } });
});

test("translate: tags, price, stock, weight, date, option", () => {
  assert.deepEqual(translateCondition(c("tag", "eq", "sale")), { tags: { has: "sale" } });
  assert.deepEqual(translateCondition(c("tag", "neq", "sale")), { NOT: { tags: { has: "sale" } } });
  assert.deepEqual(translateCondition(c("tag", "is_set")), { tags: { isEmpty: false } });
  assert.deepEqual(translateCondition(c("price", "gt", 49900)), { variants: { some: { pricePaise: { gt: 49900 } } } });
  assert.deepEqual(translateCondition(c("price", "lt", "1000")), { variants: { some: { pricePaise: { lt: 1000 } } } });
  assert.deepEqual(translateCondition(c("compare_price", "is_set")), { variants: { some: { comparePaise: { not: null } } } });
  assert.deepEqual(translateCondition(c("weight", "lt", 500)), { weightGrams: { lt: 500 } });
  assert.deepEqual(translateCondition(c("stock", "gt", 0)), { variants: { some: { stock: { gt: 0 } } } });
  const out = translateCondition(c("stock", "eq", 0)) as { AND: unknown[] };
  assert.equal(out.AND.length, 2); // has variants AND every variant == 0
  const d = translateCondition(c("created", "gt", "2025-01-01")) as { createdAt: { gt: Date } };
  assert.ok(d.createdAt.gt instanceof Date);
  const o = translateCondition(c("variant_option", "eq", "M")) as { variants: { some: { OR: unknown[] } } };
  assert.equal(o.variants.some.OR.length, 3);
  assert.ok("none" in (translateCondition(c("variant_option", "neq", "M")) as { variants: object }).variants);
});

test("translate: unusable conditions yield null; empty rule set matches NOTHING", () => {
  assert.equal(translateCondition(c("title", "eq", "")), null);
  assert.equal(translateCondition(c("price", "contains", "5")), null); // op not allowed for field
  assert.equal(translateCondition(c("created", "gt", "not-a-date")), null);
  assert.equal(translateRules(null), null);
  assert.equal(translateRules({ match: "all", conditions: [c("title", "eq", "")] }), null);
});

test("translate: match all/any wrap", () => {
  const conds = [c("vendor", "eq", "A"), c("tag", "eq", "x")];
  assert.ok("AND" in (translateRules({ match: "all", conditions: conds }) as object));
  assert.ok("OR" in (translateRules({ match: "any", conditions: conds }) as object));
  // invalid ones are dropped, valid kept
  const w = translateRules({ match: "all", conditions: [c("title", "eq", ""), c("tag", "eq", "x")] }) as { AND: unknown[] };
  assert.equal(w.AND.length, 1);
});

test("rule schema: caps and validation", () => {
  assert.equal(conditionSchema.safeParse(c("price", "gt", "abc")).success, false);
  assert.equal(conditionSchema.safeParse(c("price", "gt", 12.5)).success, false);
  assert.equal(conditionSchema.safeParse(c("tag", "contains", "x")).success, false);
  assert.equal(conditionSchema.safeParse(c("tag", "is_set")).success, true);
  assert.equal(conditionSchema.safeParse(c("title", "eq", "x".repeat(201))).success, false);
  assert.equal(ruleSetSchema.safeParse({ match: "all", conditions: [] }).success, false);
  const many = Array.from({ length: MAX_CONDITIONS + 1 }, () => c("tag", "eq", "a"));
  assert.equal(ruleSetSchema.safeParse({ match: "all", conditions: many }).success, false);
});

test("parseRuleSet / parseMeta tolerate garbage and legacy shapes", () => {
  assert.equal(parseRuleSet(null), null);
  assert.equal(parseRuleSet("x"), null);
  assert.equal(parseRuleSet({ match: "all", conditions: [{ field: "tag", op: "eq", value: "sale" }] })?.conditions.length, 1);
  // legacy placeholder op "eq" on tag works; unknown field dropped
  assert.equal(parseRuleSet({ conditions: [{ field: "nope", op: "eq", value: "x" }] }), null);
  assert.equal(parseMeta(undefined).status, "published");
  assert.equal(parseMeta({ meta: "bad" }).sort, "manual");
  const m = parseMeta({ meta: { status: "draft", sort: "bogus", description: "hi" } });
  assert.equal(m.status, "draft"); // valid fields salvaged
  assert.equal(m.sort, "manual");
  assert.equal(m.description, "hi");
});

test("image URL validation blocks dangerous schemes", () => {
  assert.equal(isSafeImageUrl("/uploads/a.png"), true);
  assert.equal(isSafeImageUrl("https://cdn.example.com/a.png"), true);
  for (const bad of ["javascript:alert(1)", "data:image/png;base64,AAAA", "//evil.com/x.png", "ftp://x/y", "https://x/y\"onerror=1", ""]) assert.equal(isSafeImageUrl(bad), false, bad);
});

const item = (id: string, over: Partial<SortItem> = {}): SortItem => ({ id, title: id, createdAt: 0, minPricePaise: 0, sold: 0, position: 0, ...over });

test("sortItems: auto sorts, pinning, stable ties", () => {
  const items = [
    item("b", { title: "Banana", minPricePaise: 300, sold: 5, createdAt: 2, position: 0 }),
    item("a", { title: "apple", minPricePaise: 100, sold: 9, createdAt: 3, position: 1 }),
    item("c", { title: "Cherry", minPricePaise: 200, sold: 1, createdAt: 1, position: 2 }),
  ];
  const ids = (s: ReturnType<typeof sortItems>) => s.map((i) => i.id).join("");
  assert.equal(ids(sortItems(items, "manual")), "bac");
  assert.equal(ids(sortItems(items, "price-asc")), "acb");
  assert.equal(ids(sortItems(items, "price-desc")), "bca");
  assert.equal(ids(sortItems(items, "best-selling")), "abc");
  assert.equal(ids(sortItems(items, "newest")), "abc");
  assert.equal(ids(sortItems(items, "alpha-asc")), "abc");
  assert.equal(ids(sortItems(items, "alpha-desc")), "cba");
  // pinned lead (in pin order), unknown pins ignored, no duplicates
  assert.equal(ids(sortItems(items, "price-asc", ["c", "zzz", "c"])), "cab");
});

test("parsePasteLines: trims, dedupes case-insensitively, caps", () => {
  const r = parsePasteLines(" SKU-1 \r\nsku-1\n\n\"SKU-2\"\nslug-a, slug-b;slug-c");
  assert.deepEqual(r.tokens, ["SKU-1", "SKU-2", "slug-a", "slug-b", "slug-c"]);
  assert.deepEqual(r.duplicates, ["sku-1"]);
  const big = parsePasteLines(Array.from({ length: 1200 }, (_, i) => `s${i}`).join("\n"));
  assert.equal(big.tokens.length, 1000);
  assert.equal(big.truncated, true);
});

test("planBulkAdd: dedupes tokens resolving to the same product, reports existing and missing", () => {
  const resolve = new Map([["sku-a", "p1"], ["sku-a2", "p1"], ["sku-b", "p2"], ["handle-c", "p3"]]);
  const r = planBulkAdd(["SKU-A", "sku-a2", "SKU-B", "handle-c", "nope"], resolve, new Set(["p2"]));
  assert.deepEqual(r.toAdd, ["p1", "p3"]);
  assert.deepEqual(r.duplicates, ["sku-a2"]);
  assert.deepEqual(r.alreadyIn, ["SKU-B"]);
  assert.deepEqual(r.notFound, ["nope"]);
});

test("planIdAdd + reconcileOrder never let the client add or drop members", () => {
  const p = planIdAdd(["a", "a", "b", "x", "c"], new Set(["a", "b", "c"]), new Set(["b"]));
  assert.deepEqual(p, { toAdd: ["a", "c"], alreadyIn: 1, unknown: 1 });
  assert.deepEqual(reconcileOrder(["c", "evil", "a", "a"], ["a", "b", "c"]), ["c", "a", "b"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.deepEqual(moveItem(["a", "b"], 5, 0), ["a", "b"]);
});

test("collectionSchema: smart requires valid rules, manual dedupes products and filters pins", () => {
  const base = { title: "T", slug: "t", template: "default", meta: { pinned: ["a", "zz"] } };
  const bad = collectionSchema.safeParse({ ...base, type: "SMART", ruleSet: null });
  assert.equal(bad.success, false);
  const ok = collectionSchema.safeParse({ ...base, type: "MANUAL", productIds: ["a", "a", "b"] });
  assert.ok(ok.success);
  if (ok.success) {
    assert.deepEqual(ok.data.productIds, ["a", "b"]);
    assert.deepEqual(ok.data.meta.pinned, ["a"]);
    assert.ok(ok.data.rules.meta);
    assert.equal("conditions" in ok.data.rules, false);
  }
  const smart = collectionSchema.safeParse({ ...base, type: "SMART", ruleSet: { match: "any", conditions: [c("tag", "eq", "x")] }, productIds: ["a"] });
  assert.ok(smart.success);
  if (smart.success) {
    assert.deepEqual(smart.data.productIds, []);
    assert.equal((smart.data.rules.conditions as unknown[]).length, 1);
  }
  assert.equal(collectionSchema.safeParse({ ...base, slug: "Bad Slug!", type: "MANUAL" }).success, false);
  assert.equal(collectionSchema.safeParse({ ...base, type: "MANUAL", meta: { image: { url: "javascript:alert(1)" } } }).success, false);
  assert.ok(buildRules({ type: "MANUAL", meta: parseMeta(null) }).meta);
});

test("markdown renders to structured data and drops unsafe links", () => {
  const b = parseMarkdown("# Hi\n\nSome **bold** and [x](javascript:alert(1)) and [ok](https://a.com)\n\n- one\n- two");
  assert.equal(b[0].t, "h");
  const p = b[1] as { t: "p"; inline: { t: string; href?: string }[] };
  assert.ok(!p.inline.some((i) => i.t === "link" && i.href?.startsWith("javascript")));
  assert.ok(p.inline.some((i) => i.t === "link" && i.href === "https://a.com"));
  assert.equal((b[2] as { items: unknown[] }).items.length, 2);
});
