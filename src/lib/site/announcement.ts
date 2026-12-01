import { z } from "zod";
import { isSafeUrl } from "@/components/blocks/safe-core";

/** Announcement bar config (StoreSetting 'announcement-config'). Pure module: safe on server and client. */
export const ANNOUNCEMENT_KEY = "announcement-config";
export const MAX_MESSAGES = 5;
export const MAX_TEXT = 140;

export {
  PRESET_IDS,
  PRESETS,
  resolveColors,
  isScheduleActive,
  matchesShowOn,
  formatCountdown,
  messageSetVersion,
} from "./announcement-helpers";
export type { PresetId, CountdownParts } from "./announcement-helpers";
import { PRESET_IDS } from "./announcement-helpers";

const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = z.string().trim().refine((s) => HEX.test(s), "Use a colour like #1d4ed8");
const optText = (n: number) => z.string().trim().max(n).optional();
const link = z
  .string()
  .trim()
  .max(2048)
  .refine((s) => s === "" || isSafeUrl(s), "That link does not look right. Use a page on your store or a full https:// address.");
const isoDate = z
  .string()
  .trim()
  .refine((s) => s === "" || !Number.isNaN(Date.parse(s)), "Pick a valid date and time");

export const messageSchema = z.strictObject({
  id: z.string().min(1).max(40),
  text: z.string().trim().min(1, "Write a message").max(MAX_TEXT, `Keep it under ${MAX_TEXT} characters`),
  linkLabel: optText(40),
  linkHref: link.optional(),
  emoji: optText(8),
});

export const announcementSchema = z
  .strictObject({
    enabled: z.boolean(),
    messages: z.array(messageSchema).max(MAX_MESSAGES, `Up to ${MAX_MESSAGES} messages`),
    rotateEverySeconds: z.number().int().min(3).max(15),
    style: z.strictObject({ preset: z.enum(PRESET_IDS), bg: hex.optional(), text: hex.optional() }),
    dismissible: z.boolean(),
    showOn: z.enum(["all", "home"]),
    startsAt: isoDate.optional(),
    endsAt: isoDate.optional(),
    countdown: z.strictObject({ enabled: z.boolean(), endsAt: isoDate, label: z.string().trim().max(40) }).optional(),
    position: z.literal("top"),
  })
  .superRefine((c, ctx) => {
    if (c.enabled && c.messages.length === 0) ctx.addIssue({ code: "custom", path: ["messages"], message: "Add at least one message" });
    if (c.style.preset === "custom" && (!c.style.bg || !c.style.text)) ctx.addIssue({ code: "custom", path: ["style"], message: "Pick both colours" });
    if (c.startsAt && c.endsAt && Date.parse(c.endsAt) <= Date.parse(c.startsAt))
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "The end must be after the start" });
    if (c.countdown?.enabled && !c.countdown.endsAt)
      ctx.addIssue({ code: "custom", path: ["countdown", "endsAt"], message: "Pick when the countdown ends" });
  });
export type AnnouncementConfig = z.infer<typeof announcementSchema>;
export type AnnouncementMessage = z.infer<typeof messageSchema>;

export const DEFAULT_ANNOUNCEMENT: AnnouncementConfig = {
  enabled: false,
  messages: [],
  rotateEverySeconds: 5,
  style: { preset: "dark" },
  dismissible: true,
  showOn: "all",
  position: "top",
};

export function parseAnnouncementConfig(raw: unknown): AnnouncementConfig | null {
  const r = announcementSchema.safeParse(raw);
  return r.success ? r.data : null;
}

export function newMessageId(): string {
  return `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Shape of the legacy header-config announcement fields. */
export type LegacyAnnouncement = {
  enabled: boolean;
  messages: { text: string; href: string }[];
  bg: string;
  fg: string;
  dismissible: boolean;
  rotateSeconds: number;
};

/** Converts the old header-config announcement so existing sites keep their bar. */
export function legacyToConfig(l: LegacyAnnouncement): AnnouncementConfig {
  const custom = HEX.test(l.bg) && HEX.test(l.fg);
  return {
    ...DEFAULT_ANNOUNCEMENT,
    enabled: l.enabled && l.messages.length > 0,
    messages: l.messages.slice(0, MAX_MESSAGES).map((m) => ({
      id: newMessageId(),
      text: m.text.slice(0, MAX_TEXT),
      ...(m.href ? { linkLabel: "Learn more", linkHref: m.href } : {}),
    })),
    rotateEverySeconds: Math.min(15, Math.max(3, Math.round(l.rotateSeconds || 5))),
    style: custom ? { preset: "custom", bg: l.bg, text: l.fg } : { preset: "dark" },
    dismissible: l.dismissible,
  };
}

function luminance(h: string): number {
  const c = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
/** WCAG contrast ratio (1 to 21). Returns 1 for invalid input. */
export function contrastRatio(a: string, b: string): number {
  if (!HEX.test(a) || !HEX.test(b)) return 1;
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
export const isReadable = (bg: string, text: string) => contrastRatio(bg, text) >= 4.5;

/* India time (UTC+5:30, no DST). Date pickers work in India time so the summary is unambiguous. */
const IST_MS = 330 * 60000;
/** "YYYY-MM-DDTHH:mm" (India time) to ISO string; "" when empty or invalid. */
export function istInputToIso(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return "";
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - IST_MS;
  return Number.isNaN(ms) ? "" : new Date(ms).toISOString();
}
/** ISO string to "YYYY-MM-DDTHH:mm" in India time; "" when empty or invalid. */
export function isoToIstInput(iso: string | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Date(t + IST_MS).toISOString().slice(0, 16);
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function istLabel(iso: string): string {
  const d = new Date(Date.parse(iso) + IST_MS);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${hh}:${mm}`;
}
/** Plain-language schedule summary. */
export function describeSchedule(startsAt?: string, endsAt?: string): string {
  const s = startsAt && !Number.isNaN(Date.parse(startsAt)) ? startsAt : "";
  const e = endsAt && !Number.isNaN(Date.parse(endsAt)) ? endsAt : "";
  if (!s && !e) return "Shows all the time.";
  if (s && e) return `Shows from ${istLabel(s)} until ${istLabel(e)} (India time).`;
  if (s) return `Shows from ${istLabel(s)} (India time), with no end date.`;
  return `Shows now, until ${istLabel(e)} (India time).`;
}

export const IDEAS = [
  "Free shipping over ₹999",
  "New arrivals just dropped",
  "Festival sale - up to 50% off",
  "Use code WELCOME10 for 10% off",
] as const;
