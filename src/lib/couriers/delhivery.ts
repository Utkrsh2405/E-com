import { z } from "zod";
import type { CourierAdapter, CourierAdapterFactory, CreateShipmentInput, NormalizedTrackingEvent } from "./types";
import { courierFetch, safeEqual, toPaise, toRupees } from "./http";

const PROD = "https://track.delhivery.com";
const STAGING = "https://staging-express.delhivery.com";

/** Delhivery reports a coarse Status plus StatusType (UD in-flight, DL delivered, RT return, PP pickup pending, CN cancelled). */
export function mapDelhiveryStatus(status: string | undefined, statusType?: string): NormalizedTrackingEvent["status"] | null {
  const s = (status ?? "").toUpperCase();
  const t = (statusType ?? "").toUpperCase();
  if (t === "RT" || s.includes("RTO") || s === "RETURNED") return "RTO";
  if (t === "CN" || s.includes("CANCEL")) return "CANCELLED";
  if (t === "DL" || s === "DELIVERED") return "DELIVERED";
  if (s.includes("OUT FOR DELIVERY") || s === "DISPATCHED") return "OUT_FOR_DELIVERY";
  if (s.includes("PICKED UP") || s === "PICKUP DONE") return "PICKED_UP";
  // Manifested/not-picked shipments also carry StatusType UD, so check them before the generic UD rule.
  if (s.includes("MANIFEST") || s.includes("NOT PICKED") || t === "PP") return "CREATED";
  if (s.includes("TRANSIT") || s.includes("PENDING") || t === "UD") return "IN_TRANSIT";
  return null;
}

const webhookSchema = z.object({
  Shipment: z.object({
    AWB: z.union([z.string(), z.number()]),
    Status: z.object({
      Status: z.string().optional(),
      StatusType: z.string().optional(),
      Instructions: z.string().optional(),
    }),
  }),
});

export const createDelhiveryAdapter: CourierAdapterFactory = ({ credentials, settings }) => {
  const apiToken = credentials.api_token ?? "";
  const webhookToken = credentials.webhook_token ?? "";
  const base = settings.mode === "live" ? PROD : STAGING;
  const pickupLocation = String(settings.pickupLocation ?? "");
  const pickupPincode = String(settings.pickupPincode ?? "");

  const api = <T>(path: string, init: { method?: string; body?: string; contentType?: string } = {}) =>
    courierFetch<T>("delhivery", `${base}${path}`, {
      method: init.method,
      body: init.body,
      headers: {
        Authorization: `Token ${apiToken}`,
        Accept: "application/json",
        ...(init.contentType ? { "Content-Type": init.contentType } : {}),
      },
    });

  const adapter: CourierAdapter = {
    id: "delhivery",
    label: "Delhivery",

    async checkServiceability(pincode, cod) {
      if (!/^\d{6}$/.test(pincode)) return false;
      const res = await api<{ delivery_codes?: { postal_code?: { pre_paid?: string; cod?: string } }[] }>(
        `/c/api/pin-codes/json/?filter_codes=${pincode}`,
      );
      const pc = res.delivery_codes?.[0]?.postal_code;
      if (!pc) return false;
      return cod ? pc.cod === "Y" : pc.pre_paid === "Y";
    },

    async calculateRates({ toPincode, parcel, cod }) {
      const qs = new URLSearchParams({
        md: "S",
        ss: "Delivered",
        d_pin: toPincode,
        o_pin: pickupPincode,
        cgm: String(Math.max(1, Math.round(parcel.weightGrams))),
        pt: cod ? "COD" : "Pre-paid",
        cod: "0",
      });
      const res = await api<{ total_amount?: number }[]>(`/api/kinko/v1/invoice/charges/.json?${qs}`);
      return (Array.isArray(res) ? res : [])
        .filter((r) => typeof r.total_amount === "number")
        .map((r) => ({ service: "Delhivery Surface", ratePaise: toPaise(r.total_amount as number) }));
    },

    async createShipment(input: CreateShipmentInput) {
      const { to, parcel } = input;
      const data = {
        shipments: [
          {
            name: to.name,
            add: [to.line1, to.line2].filter(Boolean).join(", "),
            pin: to.postalCode,
            city: to.city,
            state: to.state,
            country: to.country || "India",
            phone: to.phone,
            order: String(input.orderNumber),
            payment_mode: input.codAmountPaise ? "COD" : "Prepaid",
            cod_amount: input.codAmountPaise ? toRupees(input.codAmountPaise) : 0,
            total_amount: toRupees(input.declaredValuePaise),
            products_desc: input.items
              .map((i) => `${i.title} x${i.quantity}`)
              .join(", ")
              .slice(0, 200),
            quantity: input.items.reduce((n, i) => n + i.quantity, 0),
            weight: parcel.weightGrams,
            shipment_length: parcel.lengthCm,
            shipment_width: parcel.widthCm,
            shipment_height: parcel.heightCm,
          },
        ],
        pickup_location: { name: pickupLocation },
      };
      const body = new URLSearchParams({ format: "json", data: JSON.stringify(data) }).toString();
      const res = await api<{ success?: boolean; packages?: { waybill?: string; refnum?: string }[] }>(
        "/api/cmu/create.json",
        { method: "POST", body, contentType: "application/x-www-form-urlencoded" },
      );
      const pkg = res.packages?.[0];
      if (!res.success || !pkg?.waybill) throw new Error("delhivery shipment creation failed");
      let labelUrl: string | undefined;
      try {
        labelUrl = (await adapter.generateLabel(pkg.waybill)).url;
      } catch {
        // label can be generated later
      }
      return { awb: pkg.waybill, labelUrl, providerRef: pkg.refnum };
    },

    async generateLabel(awb) {
      const res = await api<{ packages?: { pdf_download_link?: string }[] }>(
        `/api/p/packing_slip?wbns=${encodeURIComponent(awb)}&pdf=true`,
      );
      const url = res.packages?.[0]?.pdf_download_link;
      if (!url) throw new Error("delhivery label generation failed");
      return { url };
    },

    async trackAWB(awb) {
      const res = await api<{
        ShipmentData?: {
          Shipment?: {
            Status?: { Status?: string; StatusType?: string; Instructions?: string };
            Scans?: { ScanDetail?: { Scan?: string; ScanType?: string; Instructions?: string } }[];
          };
        }[];
      }>(`/api/v1/packages/json/?waybill=${encodeURIComponent(awb)}`);
      const shipment = res.ShipmentData?.[0]?.Shipment;
      const events: NormalizedTrackingEvent[] = [];
      for (const s of shipment?.Scans ?? []) {
        const d = s.ScanDetail;
        const status = mapDelhiveryStatus(d?.Scan, d?.ScanType);
        if (status) events.push({ awb, status, note: d?.Instructions, raw: d });
      }
      const cur = mapDelhiveryStatus(shipment?.Status?.Status, shipment?.Status?.StatusType);
      if (cur && events.at(-1)?.status !== cur) {
        events.push({ awb, status: cur, note: shipment?.Status?.Instructions, raw: shipment?.Status });
      }
      return events;
    },

    async cancelShipment(awb) {
      await api("/api/p/edit", {
        method: "POST",
        body: JSON.stringify({ waybill: awb, cancellation: "true" }),
        contentType: "application/json",
      });
    },

    async verifyWebhook(rawBody, headers) {
      const bearer = headers.get("authorization")?.replace(/^(Bearer|Token)\s+/i, "");
      const provided = headers.get("x-webhook-token") ?? bearer ?? "";
      if (!webhookToken || !provided || !safeEqual(provided, webhookToken)) throw new Error("invalid webhook token");
      let json: unknown;
      try {
        json = JSON.parse(rawBody);
      } catch {
        throw new Error("invalid webhook body");
      }
      const parsed = webhookSchema.safeParse(json);
      if (!parsed.success) return null;
      const { AWB, Status } = parsed.data.Shipment;
      const status = mapDelhiveryStatus(Status.Status, Status.StatusType);
      if (!status) return null;
      return { awb: String(AWB), status, note: Status.Instructions ?? Status.Status, raw: json };
    },
  };
  return adapter;
};
