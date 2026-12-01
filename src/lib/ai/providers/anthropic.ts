import { MAX_OUTPUT_TOKENS, postJson, type ChatClient, type ChatMessage, type ToolCall } from "./types";

export const ANTHROPIC_DEFAULT_MODEL = "claude-sonnet-4-5";

type Block = Record<string, unknown>;

function toAnthropic(messages: ChatMessage[]): { role: "user" | "assistant"; content: string | Block[] }[] {
  return messages.map((m) => {
    if (m.role === "user") return { role: "user" as const, content: m.content };
    if (m.role === "assistant") {
      const blocks: Block[] = [];
      if (m.content) blocks.push({ type: "text", text: m.content });
      for (const c of m.toolCalls ?? []) blocks.push({ type: "tool_use", id: c.id, name: c.name, input: c.args ?? {} });
      return { role: "assistant" as const, content: blocks };
    }
    return {
      role: "user" as const,
      content: m.results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.content })),
    };
  });
}

export function createAnthropicClient(apiKey: string, model?: string): ChatClient {
  return {
    async chat(messages, tools, system) {
      const data = (await postJson(
        "https://api.anthropic.com/v1/messages",
        { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        {
          model: model || ANTHROPIC_DEFAULT_MODEL,
          max_tokens: MAX_OUTPUT_TOKENS,
          system,
          messages: toAnthropic(messages),
          ...(tools.length ? { tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) } : {}),
        },
      )) as { content?: { type: string; text?: string; id?: string; name?: string; input?: unknown }[] };
      let text = "";
      const toolCalls: ToolCall[] = [];
      for (const b of data.content ?? []) {
        if (b.type === "text" && b.text) text += b.text;
        else if (b.type === "tool_use" && b.id && b.name) toolCalls.push({ id: b.id, name: b.name, args: b.input ?? {} });
      }
      return { text: text || undefined, toolCalls };
    },
  };
}
