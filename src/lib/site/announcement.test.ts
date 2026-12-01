import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contrastRatio,
  DEFAULT_ANNOUNCEMENT,
  describeSchedule,
  formatCountdown,
  isoToIstInput,
  isScheduleActive,
  istInputToIso,
  legacyToConfig,
  matchesShowOn,
  messageSetVersion,
  parseAnnouncementConfig,
  resolveColors,
} from "./announcement";

const msg = (text: string, extra = {}) => ({ id: "a", text, ...extra });

test("schema caps", () => {
  assert.ok(parseAnnouncementConfig(DEFAULT_ANNOUNCEMENT));
  const base = { ...DEFAULT_ANNOUNCEMENT, enabled: true };
  assert.equal(parseAnnouncementConfig({ ...base, messages: [msg("x".repeat(141))] }), null);
  assert.ok(parseAnnouncementConfig({ ...base, messages: [msg("x".repeat(140))] }));
  assert.equal(parseAnnouncementConfig({ ...base, messages: Array.from({ length: 6 }, () => msg("hi")) }), null);
  assert.equal(parseAnnouncementConfig({ ...base, messages: [] }), null);
  assert.equal(parseAnnouncementConfig({ ...base, messages: [msg("hi", { linkHref: "javascript:alert(1)" })] }), null);
  assert.ok(parseAnnouncementConfig({ ...base, messages: [msg("hi", { linkHref: "/products" })] }));
  assert.equal(parseAnnouncementConfig({ ...base, messages: [msg("hi")], rotateEverySeconds: 2 }), null);
  assert.equal(parseAnnouncementConfig({ ...base, messages: [msg("hi")], style: { preset: "custom", bg: "#fff" } }), null);
  assert.equal(parseAnnouncementConfig({ ...base, messages: [msg("hi")], startsAt: "2026-01-02T00:00:00Z", endsAt: "2026-01-01T00:00:00Z" }), null);
});

test("schedule evaluation with injected clock", () => {
  const c = { startsAt: "2026-12-05T00:00:00.000Z", endsAt: "2026-12-07T00:00:00.000Z" };
  assert.equal(isScheduleActive(c, new Date("2026-12-04T23:59:59Z")), false);
  assert.equal(isScheduleActive(c, new Date("2026-12-05T00:00:00Z")), true);
  assert.equal(isScheduleActive(c, new Date("2026-12-07T00:00:00Z")), false);
  assert.equal(isScheduleActive({}, new Date()), true);
});

test("showOn matching", () => {
  assert.equal(matchesShowOn("all", "/products"), true);
  assert.equal(matchesShowOn("home", "/"), true);
  assert.equal(matchesShowOn("home", "/products"), false);
});

test("countdown formatting", () => {
  assert.equal(formatCountdown(0).done, true);
  assert.equal(formatCountdown(-5).done, true);
  assert.equal(formatCountdown(3661000).text, "01:01:01");
  assert.equal(formatCountdown((2 * 86400 + 3 * 3600 + 4 * 60) * 1000).text, "2d 03h 04m");
});

test("contrast helper", () => {
  assert.ok(Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 0.01);
  assert.ok(contrastRatio("#ffffff", "#fefefe") < 1.1);
  assert.equal(contrastRatio("nope", "#fff"), 1);
});

test("India time conversion and summary", () => {
  const iso = istInputToIso("2026-12-05T10:00");
  assert.equal(iso, "2026-12-05T04:30:00.000Z");
  assert.equal(isoToIstInput(iso), "2026-12-05T10:00");
  assert.equal(describeSchedule(iso, istInputToIso("2026-12-07T23:59")), "Shows from Sat 5 Dec 10:00 until Mon 7 Dec 23:59 (India time).");
  assert.equal(describeSchedule(), "Shows all the time.");
});

test("legacy migration, colours and set version", () => {
  const c = legacyToConfig({ enabled: true, messages: [{ text: "Hi", href: "/x" }], bg: "#123456", fg: "#ffffff", dismissible: false, rotateSeconds: 30 });
  assert.ok(parseAnnouncementConfig(c));
  assert.equal(c.rotateEverySeconds, 15);
  assert.deepEqual(resolveColors(c.style), { bg: "#123456", text: "#ffffff" });
  assert.equal(resolveColors({ preset: "custom", bg: "red" }).bg, "#111111");
  assert.notEqual(messageSetVersion([{ text: "a" }]), messageSetVersion([{ text: "b" }]));
});
