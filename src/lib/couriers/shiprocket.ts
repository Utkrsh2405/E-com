import { z } from "zod";
import type {
  CourierAdapter,
  CourierAdapterFactory,
  CreateShipmentInput,
  NormalizedTrackingEvent,
  ParcelInput,
} from "./types";
import { courierFetch, safeEqual, toPaise, toRupees } from "./http";

const BASE = "https://apiv2.shiprocket.in/v1/external";

// token cache keyed by account email; tokens live ~10 days, we refresh after 8.
const tokenCache = new Map<string, { token: string; expiresAt: number }>();
const TOKEN_TTL_MS = 8 * 24 * 60 * 60 * 1000;

export function mapShiprocketStatus(s: string | undefined): NormalizedTrackingEvent["status"] | null {
  const v = (s ?? "").toUpperCase().replace(/[\s_-]+/g, " ").trim();
  if (!v) return null;
  if (v.startsWith("RTO")) return "RTO";
  if (v.includes("CANCEL")) return "CANCELLED";
  if (v === "DELIVERED") return "DELIVERED";
  if (v.includes("OUT FOR DELIVERY")) return "OUT_FOR_DELIVERY";
  if (v.includes("PICKED UP") || v === "PICKUP DONE") return "PICKED_UP";
  if (v.includes("TRANSIT") || v.includes("SHIPPED") || v.includes("REACHED") || v.includes("DISPATCHED")) return "IN_TRANSIT";
  if (
    v.includes("NEW") ||
    v.includes("AWB") ||
    v.includes("PICKUP SCHEDULED") ||
    v.includes("PICKUP GENERATED") ||
    v.includes("READY TO SHIP") ||
    v.includes("MANIFEST")
  )
    return "CREATED";
  return null;
}

const webhookSchema = z.object({
  awb: z.union([z.string(), z.number()]).optional(),
  current_status: z.string().optional(),
  shipment_status: z.string().optional(),
});

export const createShiprocketAdapter: CourierAdapterFactory = ({ credentials, settings }) => {
  const email = credentials.email ?? "";
  const password = credentials.password ?? "";
  const webhookToken = credentials.webhook_token ?? "";
  const pickupLocation = String(settings.pickupLocation ?? "Primary");
  const pickupPincode = String(settings.pickupPincode ?? "");

  async function getToken(force = false): Promise<string> {
    const cached = tokenCache.get(email);
    if (!force && cached && cached.expiresAt > Date.now()) return cached.token;
    const res = await courierFetch<{ token?: string }>("shiprocket", `${BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.token) throw new Error("shiprocket authentication failed");
    tokenCache.set(email, { token: res.token, expiresAt: Date.now() + TOKEN_TTL_MS });
    return res.token;
  }

  async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const call = async (force: boolean) =>
      courierFetch<T>("shiprocket", `${BASE}${path}`, {
        method: init.method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken(force)}` },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
    try {
      return await call(false);
    } catch (e) {
      if (e instanceof Error && "status" in e && (e as { status: number }).status === 401) return call(true);
      throw e;
    }
  }

  type Courier = { courier_name: string; rate: number; estimated_delivery_days?: string | number };
  async function serviceability(toPincode: string, parcel: ParcelInput | null, cod: boolean) {
    const weightKg = Math.max(0.1, (parcel?.weightGrams ?? 500) / 1000);
    const qs = new URLSearchParams({
      pickup_postcode: pickupPincode,
      delivery_postcode: toPincode,
      weight: String(weightKg),
      cod: cod ? "1" : "0",
    });
    const res = await api<{ data?: { available_courier_companies?: Courier[] } }>(`/courier/serviceability/?${qs}`);
    return res.data?.available_courier_companies ?? [];
  }

  const adapter: CourierAdapter = {
    id: "shiprocket",
    label: "Shiprocket",

    async checkServiceability(pincode, cod) {
      if (!/^\d{6}$/.test(pincode)) return false;
      return (await serviceability(pincode, null, cod)).length > 0;
    },

    async calculateRates({ toPincode, parcel, cod }) {
      const list = await serviceability(toPincode, parcel, cod);
      return list.map((c) => ({
        service: c.courier_name,
        ratePaise: toPaise(c.rate),
        etaDays: c.estimated_delivery_days ? Number(c.estimated_delivery_days) || undefined : undefined,
      }));
    },

    async createShipment(input: CreateShipmentInput) {
      const { to, parcel } = input;
      const order = await api<{ order_id?: number; shipment_id?: number }>("/orders/create/adhoc", {
        method: "POST",
        body: {
          order_id: String(input.orderNumber),
          order_date: new Date().toISOString().slice(0, 16).replace("T", " "),
          pickup_location: pickupLocation,
          billing_customer_name: to.name,
          billing_last_name: "",
          billing_address: to.line1,
          billing_address_2: to.line2 ?? "",
          billing_city: to.city,
          billing_pincode: to.postalCode,
          billing_state: to.state,
          billing_country: to.country || "India",
          billing_phone: to.phone,
          shipping_is_billing: true,
          order_items: input.items.map((i) => ({
            name: i.title,
            sku: i.sku,
            units: i.quantity,
            selling_price: toRupees(i.pricePaise),
          })),
          payment_method: input.codAmountPaise ? "COD" : "Prepaid",
          sub_total: toRupees(input.codAmountPaise ?? input.declaredValuePaise),
          length: parcel.lengthCm ?? 10,
          breadth: parcel.widthCm ?? 10,
          height: parcel.heightCm ?? 10,
          weight: Math.max(0.1, parcel.weightGrams / 1000),
        },
      });
      if (!order.shipment_id) throw new Error("shiprocket order creation returned no shipment id");
      const shipmentId = order.shipment_id;

      const assigned = await api<{ response?: { data?: { awb_code?: string } } }>("/courier/assign/awb", {
        method: "POST",
        body: { shipment_id: shipmentId },
      });
      const awb = assigned.response?.data?.awb_code;
      if (!awb) throw new Error("shiprocket AWB assignment failed");

      let labelUrl: string | undefined;
      try {
        labelUrl = (await adapter.generateLabel(String(shipmentId))).url;
      } catch {
        // label can be generated later
      }
      return { awb, labelUrl, providerRef: String(shipmentId) };
    },

    /** Accepts a Shiprocket shipment id (providerRef) or an AWB (resolved to a shipment id via tracking). */
    async generateLabel(ref) {
      let shipmentId = ref;
      if (!/^\d{1,9}$/.test(ref)) {
        const t = await api<{ tracking_data?: { shipment_track?: { shipment_id?: number }[] } }>(
          `/courier/track/awb/${encodeURIComponent(ref)}`,
        );
        const id = t.tracking_data?.shipment_track?.[0]?.shipment_id;
        if (!id) throw new Error("shiprocket: cannot resolve shipment for label");
        shipmentId = String(id);
      }
      const res = await api<{ label_url?: string }>("/courier/generate/label", {
        method: "POST",
        body: { shipment_id: [Number(shipmentId)] },
      });
      if (!res.label_url) throw new Error("shiprocket label generation failed");
      return { url: res.label_url };
    },

    async trackAWB(awb) {
      const res = await api<{
        tracking_data?: {
          shipment_track?: { current_status?: string }[];
          shipment_track_activities?: { activity?: string; "sr-status-label"?: string; date?: string }[];
        };
      }>(`/courier/track/awb/${encodeURIComponent(awb)}`);
      const td = res.tracking_data;
      const events: NormalizedTrackingEvent[] = [];
      // activities are newest-first; emit oldest-first
      for (const a of [...(td?.shipment_track_activities ?? [])].reverse()) {
        const status = mapShiprocketStatus(a["sr-status-label"] ?? a.activity);
        if (status) events.push({ awb, status, note: a.activity, raw: a });
      }
      const current = mapShiprocketStatus(td?.shipment_track?.[0]?.current_status);
      if (current && events.at(-1)?.status !== current) events.push({ awb, status: current, raw: td?.shipment_track?.[0] });
      return events;
    },

    async cancelShipment(awb) {
      await api("/orders/cancel/shipment/awbs", { method: "POST", body: { awbs: [awb] } });
    },

    async verifyWebhook(rawBody, headers) {
      const provided = headers.get("x-api-key") ?? "";
      if (!webhookToken || !provided || !safeEqual(provided, webhookToken)) throw new Error("invalid webhook token");
      let json: unknown;
      try {
        json = JSON.parse(rawBody);
      } catch {
        throw new Error("invalid webhook body");
      }
      const parsed = webhookSchema.safeParse(json);
      if (!parsed.success || parsed.data.awb === undefined) return null;
      const status = mapShiprocketStatus(parsed.data.current_status ?? parsed.data.shipment_status);
      if (!status) return null;
      return { awb: String(parsed.data.awb), status, note: parsed.data.current_status, raw: json };
    },
  };
  return adapter;
};
