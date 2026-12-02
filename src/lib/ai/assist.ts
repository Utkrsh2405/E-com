import "server-only";
import { limitBy } from "@/lib/rate-limit";
import { getSetting, setSetting } from "@/lib/settings/store";
import { z } from "zod";
import { AI_PROVIDERS, buildClient, isAiProvider, listConfiguredAiProviders, type AiProviderId } from "./client";
import { parseJsonLoose } from "./prompt";
import type { ChatMessage } from "./providers/types";
import {
  AI_FEATURES,
  AI_HOURLY_LIMIT,
  AI_LIMIT_WINDOW_SEC,
  AI_TASKS,
  isAiTask,
  type AiFeature,
  type AiInput,
  type AiOutput,
  type AiResult,
  type AiTaskId,
} from "./tasks";

export const AI_TASK_TIMEOUT_MS = 60_000;
export const AI_RAW_OUTPUT_CAP = 20_000;
const AI_GLOBAL_HOURLY_LIMIT = 600;

const DEFAULT_PROVIDER_KEY = "ai.defaultProvider";
const FEATURES_KEY = "ai.features";

export type AiFeatureFlags = Record<AiFeature, boolean>;

export async function aiAvailable(): Promise<boolean> {
  return (await listConfiguredAiProviders()).length > 0;
}

export async function getStoredDefaultProvider(): Promise<AiProviderId | null> {
  return getSetting<AiProviderId | null>(DEFAULT_PROVIDER_KEY, (v) => (isAiProvider(v) ? v : null), null);
}

/** The admin-wide default if it is still configured, else the first configured provider. */
export async function getDefaultProvider(): Promise<AiProviderId | null> {
  const [configured, stored] = await Promise.all([listConfiguredAiProviders(), getStoredDefaultProvider()]);
  if (stored && configured.includes(stored)) return stored;
  return configured[0] ?? null;
}

export async function setDefaultProvider(p: AiProviderId): Promise<void> {
  await setSetting(DEFAULT_PROVIDER_KEY, p);
}

export async function getAiFeatureFlags(): Promise<AiFeatureFlags> {
  return getSetting<AiFeatureFlags>(
    FEATURES_KEY,
    (v) => {
      const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      return Object.fromEntries(AI_FEATURES.map((f) => [f, o[f] !== false])) as AiFeatureFlags;
    },
    Object.fromEntries(AI_FEATURES.map((f) => [f, true])) as AiFeatureFlags,
  );
}

export async function setAiFeatureFlags(flags: AiFeatureFlags): Promise<void> {
  await setSetting(FEATURES_KEY, Object.fromEntries(AI_FEATURES.map((f) => [f, !!flags[f]])));
}

/** For server pages: pass the result down as `aiEnabled` to client components. */
export async function aiEnabledFor(feature: AiFeature): Promise<boolean> {
  try {
    const [ok, flags] = await Promise.all([aiAvailable(), getAiFeatureFlags()]);
    return ok && flags[feature];
  } catch {
    return false;
  }
}

export async function getAiStatus(feature: AiFeature): Promise<{ enabled: boolean; configured: boolean; featureOn: boolean; provider: AiProviderId | null }> {
  try {
    const [provider, flags] = await Promise.all([getDefaultProvider(), getAiFeatureFlags()]);
    return { enabled: !!provider && flags[feature], configured: !!provider, featureOn: flags[feature], provider };
  } catch {
    return { enabled: false, configured: false, featureOn: false, provider: null };
  }
}

export const aiProviderIds = AI_PROVIDERS;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new Error("AI task timed out")), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(t));
}

const SAFE_ERRORS = ["AI provider timed out", "AI provider unreachable", "AI task timed out"];
const friendly = (e: unknown) =>
  e instanceof Error && (SAFE_ERRORS.includes(e.message) || e.message.startsWith("AI provider returned"))
    ? e.message
    : "The AI request failed. Please try again.";

export async function runAiTask<T extends AiTaskId>(args: {
  task: T;
  input: AiInput<T>;
  user: { id: string };
  provider?: AiProviderId;
}): Promise<AiResult<AiOutput<T>>> {
  const { task, user } = args;
  if (!isAiTask(task)) return { ok: false, error: "Unknown AI task", code: "failed" };
  // The registry is heterogeneous; widen once here and re-narrow at the return.
  const t = AI_TASKS[task] as unknown as {
    feature: AiFeature;
    input: z.ZodType;
    output: z.ZodType;
    shape: string;
    system: (i: unknown) => string;
    user: (i: unknown) => string;
  };

  const parsedInput = t.input.safeParse(args.input);
  if (!parsedInput.success) return { ok: false, error: "That input is too long or incomplete for AI.", code: "failed" };

  const limited: AiResult<AiOutput<T>> = { ok: false, error: `Hourly AI limit reached (${AI_HOURLY_LIMIT} per hour). Try again later.`, code: "rate_limited" };
  if (!(await limitBy("ai:task", user.id, AI_HOURLY_LIMIT, AI_LIMIT_WINDOW_SEC))) return limited;
  if (!(await limitBy("ai:global", "all", AI_GLOBAL_HOURLY_LIMIT, AI_LIMIT_WINDOW_SEC))) return limited;

  let client: Awaited<ReturnType<typeof buildClient>> = null;
  let flags: AiFeatureFlags;
  try {
    const provider = args.provider ?? (await getDefaultProvider());
    client = provider ? await buildClient(provider) : null;
    flags = await getAiFeatureFlags();
  } catch {
    return { ok: false, error: "AI is not set up yet. Add an API key in Settings > AI.", code: "not_configured" };
  }
  if (!client) return { ok: false, error: "AI is not set up yet. Add an API key in Settings > AI.", code: "not_configured" };
  if (!flags[t.feature]) {
    return { ok: false, error: "AI suggestions are turned off for this area in Settings > AI.", code: "disabled" };
  }

  const system = `${t.system(parsedInput.data)}\nJSON shape: ${t.shape}`;
  const messages: ChatMessage[] = [{ role: "user", content: t.user(parsedInput.data) }];

  try {
    return await withTimeout(
      (async (): Promise<AiResult<AiOutput<T>>> => {
        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await client.chat(messages, [], system);
          const raw = (res.text ?? "").slice(0, AI_RAW_OUTPUT_CAP);
          const json = parseJsonLoose(raw);
          const checked = json === undefined ? null : t.output.safeParse(json);
          if (checked?.success) return { ok: true, data: checked.data as AiOutput<T> };
          // The repair retry is a second provider call, so it costs a second unit of the hourly limit.
          if (attempt === 0 && !(await limitBy("ai:task", user.id, AI_HOURLY_LIMIT, AI_LIMIT_WINDOW_SEC))) return limited;
          // One repair retry: show the model its own output and the expected shape.
          messages.push(
            { role: "assistant", content: raw.slice(0, 4000) || "(empty)" },
            { role: "user", content: `That reply was not valid. Return ONLY valid JSON matching: ${t.shape}. Use only allowed values and respect length limits.` },
          );
        }
        return { ok: false, error: "The AI returned an unusable answer. Try again or rephrase.", code: "failed" };
      })(),
      AI_TASK_TIMEOUT_MS,
    );
  } catch (e) {
    return { ok: false, error: friendly(e), code: "failed" };
  }
}

/** Minimal connectivity check used by Settings > AI. Returns a sanitized message. */
export async function pingProvider(provider: AiProviderId): Promise<{ ok: boolean; message: string }> {
  const client = await buildClient(provider);
  if (!client) return { ok: false, message: "No active API key saved for this provider." };
  try {
    const res = await withTimeout(client.chat([{ role: "user", content: "Reply with the single word OK." }], [], "You are a connectivity test."), 30_000);
    return res.text?.trim() ? { ok: true, message: "Connected. The provider answered." } : { ok: false, message: "Connected but the provider returned an empty answer." };
  } catch (e) {
    return { ok: false, message: friendly(e) };
  }
}
