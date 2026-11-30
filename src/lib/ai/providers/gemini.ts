import { MAX_OUTPUT_TOKENS, postJson, type ChatClient, type ChatMessage, type ToolCall } from "./types";

export const GEMINI_DEFAULT_MODEL = "gemini-2.0-flash";

type Part = Record<string, unknown>;

// Gemini's OpenAPI-subset schema rejects some JSON-Schema keys; strip the ones we might emit.
function cleanSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(cleanSchema);
  if (s && typeof s === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(s)) {
      if (k === "additionalProperties" || k === "$schema") continue;
      o[k] = cleanSchema(v);
    }
    return o;
  }
  return s;
}

function toGemini(messages: ChatMessage[]): { role: "user" | "model"; parts: Part[] }[] {
  return messages.map((m) => {
    if (m.role === "user") return { role: "user" as const, parts: [{ text: m.content }] };
    if (m.role === "assistant") {
      const parts: Part[] = [];
      if (m.content) parts.push({ text: m.content });
      for (const c of m.toolCalls ?? []) parts.push({ functionCall: { name: c.name, args: c.args ?? {} } });
      return { role: "model" as const, parts };
    }
    return {
      role: "user" as const,
      parts: m.results.map((r) => ({ functionResponse: { name: r.name, response: { result: r.content } } })),
    };
  });
}

export function createGeminiClient(apiKey: string, model?: string): ChatClient {
  return {
    async chat(messages, tools, system) {
      const m = encodeURIComponent(model || GEMINI_DEFAULT_MODEL);
      const data = (await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
        { "x-goog-api-key": apiKey }, // header, not query string, so the key never appears in URLs
        {
          systemInstruction: { parts: [{ text: system }] },
          contents: toGemini(messages),
          generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS },
          ...(tools.length
            ? { tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: cleanSchema(t.parameters) })) }] }
            : {}),
        },
      )) as { candidates?: { content?: { parts?: { text?: string; functionCall?: { name: string; args?: unknown } }[] } }[] };
      let text = "";
      const toolCalls: ToolCall[] = [];
      let i = 0;
      for (const p of data.candidates?.[0]?.content?.parts ?? []) {
        if (p.text) text += p.text;
        if (p.functionCall) toolCalls.push({ id: `g${i++}`, name: p.functionCall.name, args: p.functionCall.args ?? {} });
      }
      return { text: text || undefined, toolCalls };
    },
  };
}
