import { getActiveIntegration, listActiveIntegrations } from "@/lib/integrations/store";
import { createAnthropicClient } from "./providers/anthropic";
import { createGeminiClient } from "./providers/gemini";
import { createOpenAiClient } from "./providers/openai";
import type { ChatClient } from "./providers/types";

export const AI_PROVIDERS = ["openai", "gemini", "anthropic"] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];
export const isAiProvider = (s: unknown): s is AiProviderId => typeof s === "string" && (AI_PROVIDERS as readonly string[]).includes(s);

/** Builds a chat client from the key stored (encrypted) in Settings > AI. Keys never leave the server. */
export async function buildClient(provider: AiProviderId): Promise<ChatClient | null> {
  const cfg = await getActiveIntegration("AI", provider);
  const key = cfg?.credentials.api_key;
  if (!cfg || !key) return null;
  const model = typeof cfg.settings.model === "string" && cfg.settings.model ? cfg.settings.model : undefined;
  if (provider === "openai") return createOpenAiClient(key, model);
  if (provider === "gemini") return createGeminiClient(key, model);
  return createAnthropicClient(key, model);
}

/** Providers that are active and have a key set. Returns ids only. */
export async function listConfiguredAiProviders(): Promise<AiProviderId[]> {
  const rows = await listActiveIntegrations("AI");
  return AI_PROVIDERS.filter((p) => rows.some((r) => r.provider === p && r.credentials.api_key));
}
