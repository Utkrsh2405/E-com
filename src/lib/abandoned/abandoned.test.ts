import test from "node:test";
import assert from "node:assert/strict";
import {
  DAY, HOUR, MAX_EMAILS, claimWhere, decideManual, decideNext, isQuietHour, nextDueAt, releaseWhere,
  type ScheduleConfig, type ScheduleRow,
} from "./schedule";
import { isEmail, signUnsubscribeToken, verifyUnsubscribeToken } from "./unsubscribe-token";
import { buildRecoveryEmail } from "./template";

const NO_QUIET: ScheduleConfig = { quietStartHour: 0, quietEndHour: 0, tzOffsetMinutes: 0 };
const t0 = new Date("2026-03-10T10:00:00Z");
const row = (o: Partial<ScheduleRow> = {}): ScheduleRow => ({ status: "OPEN", emailsSent: 0, lastEmailAt: null, lastActivityAt: t0, ...o });
const at = (ms: number) => new Date(t0.getTime() + ms);

test("email 1 after 1h, email 2 after 24h, email 3 after 72h", () => {
  assert.deepEqual(decideNext(row(), at(59 * 60_000), NO_QUIET), { due: false, reason: "too_early" });
  assert.deepEqual(decideNext(row(), at(HOUR), NO_QUIET), { due: true, step: 1 });
  const r1 = row({ emailsSent: 1, lastEmailAt: at(HOUR) });
  assert.equal((decideNext(r1, at(23 * HOUR), NO_QUIET) as { reason: string }).reason, "too_early");
  assert.deepEqual(decideNext(r1, at(24 * HOUR), NO_QUIET), { due: true, step: 2 });
  const r2 = row({ emailsSent: 2, lastEmailAt: at(24 * HOUR) });
  assert.equal((decideNext(r2, at(71 * HOUR), NO_QUIET) as { reason: string }).reason, "too_early");
  assert.deepEqual(decideNext(r2, at(72 * HOUR), NO_QUIET), { due: true, step: 3 });
});

test("max 3 emails, non-OPEN rows and the 14-day window are never due", () => {
  assert.equal(MAX_EMAILS, 3);
  assert.equal((decideNext(row({ emailsSent: 3 }), at(5 * DAY), NO_QUIET) as { reason: string }).reason, "max_emails");
  for (const status of ["UNSUBSCRIBED", "RECOVERED", "EXPIRED"]) {
    assert.equal((decideNext(row({ status }), at(2 * HOUR), NO_QUIET) as { reason: string }).reason, "not_open");
    assert.equal(decideManual(row({ status })).due, false);
  }
  assert.equal((decideNext(row(), at(15 * DAY), NO_QUIET) as { reason: string }).reason, "window_closed");
});

test("minimum gap between emails", () => {
  const r = row({ emailsSent: 1, lastEmailAt: at(23 * HOUR) });
  assert.equal((decideNext(r, at(24 * HOUR), NO_QUIET) as { reason: string }).reason, "gap");
});

test("quiet hours use the store timezone and wrap midnight", () => {
  const ist: ScheduleConfig = { quietStartHour: 21, quietEndHour: 8, tzOffsetMinutes: 330 };
  assert.equal(isQuietHour(new Date("2026-03-10T16:00:00Z"), ist), true); // 21:30 IST
  assert.equal(isQuietHour(new Date("2026-03-10T01:00:00Z"), ist), true); // 06:30 IST
  assert.equal(isQuietHour(new Date("2026-03-10T05:00:00Z"), ist), false); // 10:30 IST
  assert.equal(isQuietHour(new Date("2026-03-10T16:00:00Z"), NO_QUIET), false);
  assert.equal((decideNext(row(), new Date("2026-03-10T16:00:00Z"), ist) as { reason: string }).reason, "quiet_hours");
});

test("manual send ignores delay and quiet hours but not the cap", () => {
  assert.deepEqual(decideManual(row()), { due: true, step: 1 });
  assert.deepEqual(decideManual(row({ emailsSent: 2 })), { due: true, step: 3 });
  assert.equal(decideManual(row({ emailsSent: 3 })).due, false);
});

test("nextDueAt", () => {
  assert.equal(nextDueAt(row())?.getTime(), at(HOUR).getTime());
  assert.equal(nextDueAt(row({ emailsSent: 3 })), null);
  assert.equal(nextDueAt(row({ status: "RECOVERED" })), null);
});

test("claim predicate pins emailsSent and lastEmailAt (idempotent claims)", () => {
  const last = at(HOUR);
  const c = claimWhere({ id: "c1", emailsSent: 1, lastEmailAt: last });
  assert.deepEqual(c, { id: "c1", status: "OPEN", emailsSent: 1, lastEmailAt: last });
  assert.equal(claimWhere({ id: "c1", emailsSent: 0, lastEmailAt: null }).lastEmailAt, null);
  assert.deepEqual(releaseWhere("c1", 2, last), { id: "c1", status: "OPEN", emailsSent: 2, lastEmailAt: last });
});

// Simulated atomic claim: two workers read the same row; only the first conditional update wins.
test("two concurrent workers cannot both claim the same email", () => {
  const db = { id: "c1", status: "OPEN", emailsSent: 0, lastEmailAt: null as Date | null };
  const updateMany = (w: ReturnType<typeof claimWhere>, now: Date) => {
    if (db.id === w.id && db.status === w.status && db.emailsSent === w.emailsSent && (db.lastEmailAt?.getTime() ?? null) === (w.lastEmailAt?.getTime() ?? null)) {
      db.emailsSent++; db.lastEmailAt = now; return 1;
    }
    return 0;
  };
  const snapshot = { id: "c1", emailsSent: 0, lastEmailAt: null };
  assert.equal(updateMany(claimWhere(snapshot), at(HOUR)), 1);
  assert.equal(updateMany(claimWhere(snapshot), at(HOUR)), 0);
});

test("unsubscribe token roundtrip, tamper and wrong-secret rejection", () => {
  const tok = signUnsubscribeToken("  Jane@Example.COM ", "s3cret");
  assert.equal(verifyUnsubscribeToken(tok, "s3cret"), "jane@example.com");
  assert.equal(verifyUnsubscribeToken(tok, "other"), null);
  assert.equal(verifyUnsubscribeToken(tok, ""), null);
  const [a, b] = tok.split(".");
  const forged = `${Buffer.from("evil@example.com").toString("base64url")}.${b}`;
  assert.equal(verifyUnsubscribeToken(forged, "s3cret"), null);
  assert.equal(verifyUnsubscribeToken(`${a}.${b.slice(0, -2)}AA`, "s3cret"), null);
  for (const bad of ["", "x", "a.b.c", ".", `${a}.`, "a".repeat(500)]) assert.equal(verifyUnsubscribeToken(bad, "s3cret"), null);
  assert.equal(signUnsubscribeToken("a@b.co", "k"), signUnsubscribeToken("A@B.CO", "k"));
});

test("isEmail rejects header-injection style input", () => {
  assert.equal(isEmail("a@b.co"), true);
  assert.equal(isEmail("a@b.co\nBcc: x@y.z"), false);
  assert.equal(isEmail("no-at.example.com"), false);
});

test("recovery email escapes html and refuses non-http links", () => {
  const m = buildRecoveryEmail({
    step: 2, storeName: "Shop <b>", items: [{ title: "<script>alert(1)</script>", qty: 2 }], totalFormatted: "Rs 10",
    recoverUrl: "javascript:alert(1)", unsubscribeUrl: "https://x.test/unsubscribe/t", discountCode: "BACK-ABCD1234", discountText: "10% off", discountExpires: "2026-03-13",
  });
  assert.ok(!m.html.includes("<script>"));
  assert.ok(!m.html.includes("javascript:"));
  assert.ok(m.html.includes("&lt;script&gt;"));
  assert.ok(m.text.includes("BACK-ABCD1234") && m.html.includes("BACK-ABCD1234"));
  assert.ok(!/[\r\n]/.test(m.subject));
  const m1 = buildRecoveryEmail({ step: 1, storeName: "S", items: [], totalFormatted: "1", recoverUrl: "https://s.test/r", unsubscribeUrl: "https://s.test/u" });
  assert.ok(!m1.text.includes("Use code"));
});
