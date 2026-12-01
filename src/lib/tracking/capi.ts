const TIMEOUT_MS = 5000;

export type MetaUserData = {
  /** Already-hashed values (sha256 hex). */
  em?: string[];
  ph?: string[];
  country?: string[];
  client_ip_address?: string;
  client_user_agent?: string;
  fbp?: string;
  fbc?: string;
};

export type MetaEvent = {
  event_name: string;
  event_id: string;
  /** Unix seconds. */
  event_time?: number;
  event_source_url?: string;
  user_data: MetaUserData;
  custom_data?: Record<string, unknown>;
};

export type SendResult = { ok: boolean; status?: number; error?: string };

/** Never includes the access token in errors/logs. */
export async function sendMetaEvent(
  cfg: { pixelId: string; accessToken: string; testEventCode?: string },
  ev: MetaEvent,
): Promise<SendResult> {
  if (!/^[0-9]{5,20}$/.test(cfg.pixelId)) return { ok: false, error: "bad pixel id" };
  try {
    const body: Record<string, unknown> = {
      data: [
        {
          event_name: ev.event_name,
          event_time: ev.event_time ?? Math.floor(Date.now() / 1000),
          event_id: ev.event_id,
          event_source_url: ev.event_source_url,
          action_source: "website",
          user_data: ev.user_data,
          custom_data: ev.custom_data,
        },
      ],
      access_token: cfg.accessToken,
    };
    if (cfg.testEventCode) body.test_event_code = cfg.testEventCode;
    const res = await fetch(`https://graph.facebook.com/v21.0/${cfg.pixelId}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { ok: res.ok, status: res.status };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.name : "error" };
  }
}

export type Ga4Event = { name: string; params?: Record<string, unknown> };

export async function sendGa4Event(
  cfg: { measurementId: string; apiSecret: string },
  clientId: string,
  events: Ga4Event[],
): Promise<SendResult> {
  if (!/^G-[A-Z0-9]{6,12}$/.test(cfg.measurementId)) return { ok: false, error: "bad measurement id" };
  try {
    const qs = new URLSearchParams({ measurement_id: cfg.measurementId, api_secret: cfg.apiSecret });
    const res = await fetch(`https://www.google-analytics.com/mp/collect?${qs}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, events }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { ok: res.ok, status: res.status };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.name : "error" };
  }
}
