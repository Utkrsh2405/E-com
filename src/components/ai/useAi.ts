"use client";

import { useCallback, useRef, useState } from "react";
import { runAiAction } from "@/lib/ai/actions";
import type { AiErrorCode, AiInput, AiOutput, AiTaskId } from "@/lib/ai/tasks";

const MESSAGES: Record<AiErrorCode, string> = {
  not_configured: "AI is not set up yet. Add an API key in Settings > AI.",
  rate_limited: "You have reached the hourly AI limit. Please try again later.",
  disabled: "AI is turned off for this area in Settings > AI.",
  forbidden: "You do not have permission to use AI here.",
  failed: "The AI could not produce a result. Please try again.",
};

export type UseAi<T extends AiTaskId> = {
  run: (input: AiInput<T>) => Promise<AiOutput<T> | null>;
  data: AiOutput<T> | null;
  pending: boolean;
  error: string | null;
  code: AiErrorCode | null;
  reset: () => void;
};

/** Calls the AI server action for one task and tracks pending / error / rate-limit state. */
export function useAi<T extends AiTaskId>(task: T): UseAi<T> {
  const [data, setData] = useState<AiOutput<T> | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<AiErrorCode | null>(null);
  const seq = useRef(0);

  const run = useCallback(
    async (input: AiInput<T>) => {
      const id = ++seq.current;
      setPending(true);
      setData(null);
      setError(null);
      setCode(null);
      try {
        const res = await runAiAction(task, input);
        if (id !== seq.current) return null; // superseded by a newer request or reset
        if (res.ok) {
          setData(res.data as AiOutput<T>);
          return res.data as AiOutput<T>;
        }
        setCode(res.code);
        setError(res.code === "failed" ? res.error || MESSAGES.failed : MESSAGES[res.code]);
        return null;
      } catch {
        if (id === seq.current) {
          setCode("failed");
          setError(MESSAGES.failed);
        }
        return null;
      } finally {
        if (id === seq.current) setPending(false);
      }
    },
    [task],
  );

  const reset = useCallback(() => {
    seq.current++;
    setData(null);
    setPending(false);
    setError(null);
    setCode(null);
  }, []);

  return { run, data, pending, error, code, reset };
}
