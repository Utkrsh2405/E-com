import { MAX_OUTPUT_TOKENS, parseArgs, postJson, type ChatClient, type ChatMessage, type ToolCall } from "./types";

export const OPENAI_DEFAULT_MODEL = "gpt-4o-mini";

type OaMsg = Record<string, unknown>;

function toOa(messages: ChatMessage[], system: string): OaMsg[] {
  const out: OaMsg[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (m.role === "user") out.push({ role: "user", content: m.content });
    else if (m.role === "assistant") {
      out.push({
        role: "assistant",
        content: m.content || null,
        ...(m.toolCalls?.length
          ? {
              tool_calls: m.toolCalls.map((c) => ({
                id: c.id,
                type: "function",
                function: { name: c.name, arguments: JSON.stringify(c.args ?? {}) },
              })),
            }
          : {}),
      });
    } else for (const r of m.results) out.push({ role: "tool", tool_call_id: r.id, content: r.content });
  }
  return out;
}

export function createOpenAiClient(apiKey: string, model?: string): ChatClient {
  return {
    async chat(messages, tools, system) {
      const data = (await postJson(
        "https://api.openai.com/v1/chat/completions",
        { authorization: `Bearer ${apiKey}` },
        {
          model: model || OPENAI_DEFAULT_MODEL,
          messages: toOa(messages, system),
          max_tokens: MAX_OUTPUT_TOKENS,
          ...(tools.length
            ? { tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })) }
            : {}),
        },
      )) as { choices?: { message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[] };
      const msg = data.choices?.[0]?.message;
      const toolCalls: ToolCall[] = (msg?.tool_calls ?? []).map((c) => ({ id: c.id, name: c.function.name, args: parseArgs(c.function.arguments) }));
      return { text: msg?.content ?? undefined, toolCalls };
    },
  };
}
