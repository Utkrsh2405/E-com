import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aggregateRatings, barPercent, cleanPlain, csvCell, replySchema, reviewInputSchema, summaryFromGroups } from "./validate";

const ok = { productId: "p1", rating: "5", body: "Really nice product, fits well.", name: "Asha" };

describe("reviewInputSchema", () => {
  it("accepts a valid review and coerces rating", () => {
    const r = reviewInputSchema.safeParse(ok);
    assert.equal(r.success, true);
    if (r.success) assert.equal(r.data.rating, 5);
  });
  it("rejects bad rating, short body, short name", () => {
    assert.equal(reviewInputSchema.safeParse({ ...ok, rating: "0" }).success, false);
    assert.equal(reviewInputSchema.safeParse({ ...ok, rating: "6" }).success, false);
    assert.equal(reviewInputSchema.safeParse({ ...ok, rating: "4.5" }).success, false);
    assert.equal(reviewInputSchema.safeParse({ ...ok, body: "short" }).success, false);
    assert.equal(reviewInputSchema.safeParse({ ...ok, name: "A" }).success, false);
  });
  it("enforces length caps", () => {
    assert.equal(reviewInputSchema.safeParse({ ...ok, body: "x".repeat(2001) }).success, false);
    assert.equal(reviewInputSchema.safeParse({ ...ok, title: "t".repeat(101) }).success, false);
  });
  it("honeypot must be empty", () => {
    assert.equal(reviewInputSchema.safeParse({ ...ok, website: "http://spam" }).success, false);
  });
  it("blocks link spam", () => {
    assert.equal(reviewInputSchema.safeParse({ ...ok, body: "buy at http://a.com and http://b.com now please" }).success, false);
  });
  it("strips control and bidi characters", () => {
    assert.equal(cleanPlain("a\u0000b‮c  \r\n\n\n\nd"), "abc\n\nd");
  });
  it("reply validated", () => {
    assert.equal(replySchema.safeParse("Thanks!").success, true);
    assert.equal(replySchema.safeParse("   ").success, false);
  });
});

describe("aggregation", () => {
  it("computes average, distribution and ignores invalid ratings", () => {
    const s = aggregateRatings([5, 5, 4, 1, 9, 0, 2.5]);
    assert.equal(s.count, 4);
    assert.equal(s.average, 3.8);
    assert.deepEqual(s.distribution, { 1: 1, 2: 0, 3: 0, 4: 1, 5: 2 });
    assert.equal(barPercent(s, 5), 50);
  });
  it("empty", () => {
    const s = aggregateRatings([]);
    assert.deepEqual([s.count, s.average, barPercent(s, 5)], [0, 0, 0]);
  });
  it("from groups", () => assert.equal(summaryFromGroups([{ rating: 5, count: 3 }, { rating: 3, count: 1 }]).average, 4.5));
});

describe("csvCell", () => {
  it("neutralises formulas and quotes", () => {
    assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
    assert.equal(csvCell('a,"b"'), '"a,""b"""');
    assert.equal(csvCell(null), "");
  });
});
