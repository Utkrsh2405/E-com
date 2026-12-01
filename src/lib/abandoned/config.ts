import { z } from "zod";
import { getSetting } from "@/lib/settings/store";
import { DEFAULT_SCHEDULE, type ScheduleConfig } from "./schedule";

export const ABANDONED_CONFIG_KEY = "abandoned-config";

export const abandonedConfigSchema = z.object({
  enabled: z.boolean().default(true),
  quietStartHour: z.number().int().min(0).max(23).default(DEFAULT_SCHEDULE.quietStartHour),
  quietEndHour: z.number().int().min(0).max(23).default(DEFAULT_SCHEDULE.quietEndHour),
  tzOffsetMinutes: z.number().int().min(-720).max(840).default(DEFAULT_SCHEDULE.tzOffsetMinutes),
  /** Email #2 includes a single-use code when true. */
  incentiveEnabled: z.boolean().default(false),
  incentivePercent: z.number().int().min(1).max(50).default(10),
  incentiveValidDays: z.number().int().min(1).max(14).default(3),
  /** Cap on recovery emails to one address per 24h across all its checkouts. */
  perEmailDailyCap: z.number().int().min(1).max(5).default(2),
});
export type AbandonedConfig = z.infer<typeof abandonedConfigSchema>;

export const DEFAULT_ABANDONED_CONFIG: AbandonedConfig = abandonedConfigSchema.parse({});

export const parseAbandonedConfig = (v: unknown): AbandonedConfig => {
  const r = abandonedConfigSchema.safeParse(v);
  return r.success ? r.data : DEFAULT_ABANDONED_CONFIG;
};

export const getAbandonedConfig = () => getSetting(ABANDONED_CONFIG_KEY, parseAbandonedConfig, DEFAULT_ABANDONED_CONFIG);

export const scheduleOf = (c: AbandonedConfig): ScheduleConfig => ({
  quietStartHour: c.quietStartHour,
  quietEndHour: c.quietEndHour,
  tzOffsetMinutes: c.tzOffsetMinutes,
});
