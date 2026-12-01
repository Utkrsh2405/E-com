// Zod-free pure helpers shared by the client announcement bar (keeps zod out of storefront bundles).
import type { AnnouncementConfig } from "./announcement";

const HEX = /^#[0-9a-fA-F]{6}$/;

export const PRESET_IDS = ["dark", "brand", "light", "accent", "success", "warning", "custom"] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export const PRESETS: Record<Exclude<PresetId, "custom">, { label: string; bg: string; text: string }> = {
  dark: { label: "Midnight", bg: "#111111", text: "#ffffff" },
  brand: { label: "Ocean", bg: "#1d4ed8", text: "#ffffff" },
  light: { label: "Snow", bg: "#f4f4f5", text: "#18181b" },
  accent: { label: "Berry", bg: "#be185d", text: "#ffffff" },
  success: { label: "Fresh", bg: "#15803d", text: "#ffffff" },
  warning: { label: "Sunny", bg: "#fbbf24", text: "#1c1917" },
};

/** Colours that may reach inline styles: preset table or validated hex only. */
export function resolveColors(style: AnnouncementConfig["style"]): { bg: string; text: string } {
  if (style.preset !== "custom") return PRESETS[style.preset];
  return {
    bg: style.bg && HEX.test(style.bg) ? style.bg : PRESETS.dark.bg,
    text: style.text && HEX.test(style.text) ? style.text : PRESETS.dark.text,
  };
}

/** Is the schedule window open at `now`? Missing bounds are open-ended. */
export function isScheduleActive(c: Pick<AnnouncementConfig, "startsAt" | "endsAt">, now: Date): boolean {
  const t = now.getTime();
  if (c.startsAt && t < Date.parse(c.startsAt)) return false;
  if (c.endsAt && t >= Date.parse(c.endsAt)) return false;
  return true;
}

export function matchesShowOn(showOn: AnnouncementConfig["showOn"], pathname: string): boolean {
  return showOn === "all" || pathname === "/";
}

export type CountdownParts = { done: boolean; days: number; hours: number; minutes: number; seconds: number; text: string };
export function formatCountdown(msLeft: number): CountdownParts {
  if (!Number.isFinite(msLeft) || msLeft <= 0) return { done: true, days: 0, hours: 0, minutes: 0, seconds: 0, text: "" };
  const total = Math.floor(msLeft / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  const text = days > 0 ? `${days}d ${p(hours)}h ${p(minutes)}m` : `${p(hours)}:${p(minutes)}:${p(seconds)}`;
  return { done: false, days, hours, minutes, seconds, text };
}

/** Changes whenever the visible messages change, so a dismissed bar re-appears for new content. */
export function messageSetVersion(messages: { text: string; linkHref?: string }[]): string {
  const s = messages.map((m) => `${m.text}|${m.linkHref ?? ""}`).join("\n");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

