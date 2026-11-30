// Forwards raw clickstream events to Tinybird (Events API). No-op when unset. Never Postgres.

export interface SinkEvent {
  timestamp: string;
  event: string;
  sessionId: string;
  path: string;
  referrer?: string;
  utm?: Record<string, string>;
  valuePaise?: number;
}

export async function forwardToTinybird(events: SinkEvent[]): Promise<void> {
  const host = process.env.TINYBIRD_HOST?.replace(/\/$/, "");
  const token = process.env.TINYBIRD_TOKEN;
  if (!host || !token || events.length === 0) return;
  const name = process.env.TINYBIRD_DATASOURCE || "storefront_events";
  try {
    await fetch(`${host}/v0/events?name=${encodeURIComponent(name)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-ndjson" },
      body: events.map((e) => JSON.stringify(e)).join("\n"),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // best effort
  }
}
