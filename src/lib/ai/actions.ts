"use server";

import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { pingProvider, runAiTask } from "./assist";
import { isAiProvider } from "./client";
import { AI_TASKS, isAiTask, type AiResult } from "./tasks";

/**
 * Entry point for client components. Permission is derived from the task (blog/page -> pages:write,
 * product -> products:write, collection -> collections:write, report -> reports:read). Rate limiting
 * (AI_HOURLY_LIMIT per user) happens inside runAiTask. Audit rows never contain prompts or outputs.
 */
export async function runAiAction(task: string, input: unknown): Promise<AiResult<unknown>> {
  if (!isAiTask(task)) return { ok: false, error: "Unknown AI task", code: "failed" };
  let user;
  try {
    user = await requirePermission(AI_TASKS[task].permission);
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: "You do not have permission to use AI here.", code: "forbidden" };
    throw e;
  }
  const result = await runAiTask({ task, input: input as never, user });
  await audit(user.id, "ai.task", undefined, { task, ok: result.ok, code: result.ok ? undefined : result.code }).catch(() => {});
  return result;
}

export type AiTestResult = { ok: boolean; message: string };

/** Settings > AI "Test connection". Sends a tiny fixed prompt; never returns provider output or keys. */
export async function testAiProvider(provider: string): Promise<AiTestResult> {
  const user = await requirePermission("integrations:manage");
  if (!isAiProvider(provider)) return { ok: false, message: "Unknown provider." };
  if (!(await limitBy("ai:test", user.id, 10, 3600))) return { ok: false, message: "Too many tests. Try again in a while." };
  const r = await pingProvider(provider);
  await audit(user.id, "ai.test", undefined, { provider, ok: r.ok }).catch(() => {});
  return r;
}
