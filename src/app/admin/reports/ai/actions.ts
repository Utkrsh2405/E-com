"use server";

import { z } from "zod";
import { rateLimit } from "@/lib/analytics/store";
import { AI_PROVIDERS, listConfiguredAiProviders, runReportAgent } from "@/lib/ai/agent";
import { getAiFeatureFlags, getDefaultProvider } from "@/lib/ai/assist";
import { audit, requirePermission } from "@/lib/guard";

export type AiReportState = { ok?: boolean; error?: string; output?: string; provider?: string } | undefined;

const input = z.object({
  provider: z.enum(AI_PROVIDERS).optional(),
  prompt: z.string().trim().min(3, "Enter a prompt").max(2000, "Prompt must be 2000 characters or fewer"),
});

const RATE_LIMIT = 5; // runs
const RATE_WINDOW_SEC = 600; // per 10 minutes, per user

export async function generateAiReport(_prev: AiReportState, formData: FormData): Promise<AiReportState> {
  const user = await requirePermission("reports:read");
  const parsed = input.safeParse({ provider: formData.get("provider") || undefined, prompt: formData.get("prompt") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid request" };
  const { prompt } = parsed.data;
  if (!(await getAiFeatureFlags()).reports) return { error: "AI is turned off for reports in Settings > AI." };

  const configured = await listConfiguredAiProviders();
  // The admin-wide default is used unless the user picked another configured provider (shown only when 2+ exist).
  const provider = parsed.data.provider ?? (await getDefaultProvider());
  if (!provider || !configured.includes(provider)) return { error: "That AI provider is not configured or not active." };

  if (!(await rateLimit(`aireport:${user.id}`, RATE_LIMIT, RATE_WINDOW_SEC))) {
    return { error: "Rate limit reached. Please wait a few minutes before generating another report." };
  }

  const result = await runReportAgent(provider, prompt);
  // Audit metadata: provider and prompt length only (never prompt content, output or keys).
  await audit(user.id, "ai.report.run", result.ok ? { type: "AiReportHistory", id: result.id } : undefined, {
    provider,
    promptLength: prompt.length,
    ok: result.ok,
  });
  if (!result.ok) return { error: result.error };
  return { ok: true, output: result.output, provider };
}
