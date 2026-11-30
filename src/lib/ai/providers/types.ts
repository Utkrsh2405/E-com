/** Normalized, provider-agnostic chat types. Tool calling only; nothing here can mutate store data. */
export type ToolSpec = {
  name: string;
  description: string;
  /** JSON Schema (object). */
  parameters: Record<string, unknown>;
};

export type ToolCall = { id: string; name: string; args: unknown };
export type ToolResult = { id: string; name: string; content: string };

export type ChatMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool"; results: ToolResult[] };

export type ChatResponse = { text?: string; toolCalls: ToolCall[] };

export interface ChatClient {
  chat(messages: ChatMessage[], tools: ToolSpec[], system: string): Promise<ChatResponse>;
}

export const REQUEST_TIMEOUT_MS = 45_000;
export const MAX_OUTPUT_TOKENS = 2000;

export class AiProviderError extends Error {}

/** fetch with timeout. Error messages never include request headers/URLs (keys may be present). */
export async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new AiProviderError(timedOut ? "AI provider timed out" : "AI provider unreachable");
  }
  if (!res.ok) {
    throw new AiProviderError(`AI provider returned HTTP ${res.status}`);
  }
  try {
    return await res.json();
  } catch {
    throw new AiProviderError("AI provider returned invalid JSON");
  }
}

export function parseArgs(raw: unknown): unknown {
  if (typeof raw !== "string") return raw ?? {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
