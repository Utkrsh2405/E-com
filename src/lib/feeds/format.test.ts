import test from "node:test";
import assert from "node:assert/strict";
import { escapeXml, csvCell, plainText, formatPrice, buildRows, xmlItem, stripInvalidXmlChars } from "./format";

test("escapeXml escapes specials and strips control chars", () => {
  assert.equal(escapeXml(`a&b<c>"d"'e'`), "a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;");
  assert.equal(escapeXml("x\u0000y\u000Bz\u001F"), "xyz");
  assert.equal(escapeXml("tab\tnl\n"), "tab\tnl\n");
  assert.equal(stripInvalidXmlChars("a\uD800b"), "ab");
});

test("csvCell quotes and neutralizes formulas", () => {
  assert.equal(csvCell("plain"), "plain");
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(csvCell("+1"), "'+1");
  assert.equal(csvCell("-1"), "'-1");
  assert.equal(csvCell("@x"), "'@x");
  assert.equal(csvCell("\tx"), '"\'\tx"');
  assert.equal(csvCell("\rx"), '"\'\rx"');
  assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
  assert.equal(csvCell(undefined), "");
});

test("plainText strips markup and truncates", () => {
  assert.equal(plainText("<p>Hi &amp; <b>bye</b></p><script>x()</script>"), "Hi & bye");
  assert.equal(Array.from(plainText("a".repeat(50), 10)).length, 10);
});

test("price and sale mapping", () => {
  assert.equal(formatPrice(129900), "1299.00 INR");
  assert.equal(formatPrice(5), "0.05 INR");
  const [r] = buildRows(
    { id: "p1", title: "T", slug: "t", description: null, mediaUrls: ["/api/media/1", "https://x/y.jpg"] },
    [{ sku: "S1", title: null, pricePaise: 90000, comparePaise: 129900, stock: 0, attributes: { Size: "M", color: "Black" } }],
    { siteUrl: "https://shop.test/", brand: "B" },
  );
  assert.equal(r.price, "1299.00 INR");
  assert.equal(r.salePrice, "900.00 INR");
  assert.equal(r.availability, "out of stock");
  assert.equal(r.imageLink, "https://shop.test/api/media/1");
  assert.equal(r.link, "https://shop.test/products/t");
  assert.equal(r.size, "M");
  assert.match(xmlItem(r), /<g:color>Black<\/g:color>/);
});
