import assert from "node:assert/strict";
import { test } from "node:test";
import type { Block } from "@/components/blocks/tree";
import { DEFAULT_COLORS } from "@/lib/pages/theme-shared";
import { destinationHref, parseDestination } from "./destinations";
import { describeSummary, summarizeChanges, timeAgo } from "./diff";
import { parseMode } from "./mode";
import { plainIssue } from "./plain-errors";
import { computeTips } from "./tips";

const blk = (id: string, type: string, props: Record<string, unknown> = {}): Block => ({ id, type, props });

test("parseMode defaults to simple", () => {
  assert.equal(parseMode(null), "simple");
  assert.equal(parseMode("garbage"), "simple");
  assert.equal(parseMode("advanced"), "advanced");
});

test("destinations produce safe hrefs", () => {
  assert.equal(destinationHref({ kind: "home" }), "/");
  assert.equal(destinationHref({ kind: "collection", collection: "shoes" }), "/collections/shoes");
  assert.equal(destinationHref({ kind: "collection", collection: "../x" }), null);
  assert.equal(destinationHref({ kind: "external", url: "javascript:alert(1)" }), null);
  assert.equal(destinationHref({ kind: "external", url: "https://a.com" }), "https://a.com");
  assert.deepEqual(parseDestination("/collections/shoes"), { kind: "collection", collection: "shoes" });
  assert.equal(parseDestination("https://a.com").kind, "external");
  assert.equal(parseDestination("").kind, "none");
});

test("summarizeChanges counts added/removed/edited", () => {
  const pub = [blk("a", "Heading", { text: "x" }), blk("b", "Spacer", { height: 8 })];
  const cur = [blk("a", "Heading", { text: "y" }), blk("c", "Divider")];
  const s = summarizeChanges(pub, cur);
  assert.deepEqual([s.added, s.removed, s.edited], [1, 1, 1]);
  assert.equal(summarizeChanges(pub, pub).same, true);
  assert.equal(summarizeChanges(pub, [pub[1], pub[0]]).same, false);
  assert.equal(describeSummary(s, true).length, 3);
});

test("timeAgo", () => {
  const now = Date.now();
  assert.equal(timeAgo(new Date(now - 2 * 3600_000).toISOString(), now), "2 hours ago");
  assert.equal(timeAgo(new Date(now - 5000).toISOString(), now), "just now");
});

test("plainIssue avoids jargon", () => {
  assert.match(plainIssue("heading: Too big: expected string to have <=200 characters"), /too long/);
  assert.match(plainIssue("href: Must be an https:// URL or a /path"), /https:\/\//);
  assert.match(plainIssue("color: Use a hex color like #1a2b3c"), /colour/);
});

test("computeTips flags missing heading, alt, empty button, low contrast", () => {
  const tree = [
    blk("1", "Image", { image: { url: "/a.png", alt: "" } }),
    blk("2", "Button", { label: "", link: { href: "/x" } }),
    blk("3", "Text", { content: "hi", style: { textColor: "#cccccc", background: "#ffffff" } }),
  ];
  const ids = computeTips(tree, DEFAULT_COLORS).map((t) => t.id);
  assert.ok(ids.includes("no-heading"));
  assert.ok(ids.includes("alt:1"));
  assert.ok(ids.includes("btn:2"));
  assert.ok(ids.includes("contrast:3"));
  assert.equal(computeTips([blk("h", "Heading", { text: "Hi" })], DEFAULT_COLORS).length, 0);
});

import { slugify, slugProblem } from "./slug";
import { liveUrl, pageStatus, saveText } from "./status";

test("slugify", () => {
  assert.equal(slugify("  About Us! "), "about-us");
  assert.equal(slugify("Cafe\u0301 & Bar"), "cafe-and-bar");
  assert.equal(slugProblem(slugify("***")), "Type a name for your page.");
});

test("status helpers", () => {
  assert.equal(pageStatus(false, false, false).label, "Draft - not live yet");
  assert.equal(pageStatus(true, true, false).label, "Live with unpublished changes");
  assert.equal(pageStatus(true, false, false).label, "Live");
  assert.equal(saveText(false, true, true), "Could not save - retrying");
  assert.equal(liveUrl("HOME", null), "/");
  assert.equal(liveUrl("CUSTOM_PAGE", "about"), "/pages/about");
});
