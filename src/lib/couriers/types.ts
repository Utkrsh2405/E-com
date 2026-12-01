export type CourierProviderId = "shiprocket" | "delhivery";

export interface ParcelInput {
  weightGrams: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
}

export interface ShipAddress {
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface CreateShipmentInput {
  orderNumber: number;
  orderId: string;
  to: ShipAddress;
  parcel: ParcelInput;
  items: { sku: string; title: string; quantity: number; pricePaise: number }[];
  codAmountPaise?: number; // set when payment method is COD
  declaredValuePaise: number;
}

export type NormalizedTrackingEvent = {
  awb: string;
  status: "CREATED" | "PICKED_UP" | "IN_TRANSIT" | "OUT_FOR_DELIVERY" | "DELIVERED" | "RTO" | "CANCELLED";
  note?: string;
  raw: unknown;
};

export interface CourierAdapter {
  id: CourierProviderId;
  label: string;
  checkServiceability(pincode: string, cod: boolean): Promise<boolean>;
  calculateRates(input: { toPincode: string; parcel: ParcelInput; cod: boolean }): Promise<{ service: string; ratePaise: number; etaDays?: number }[]>;
  createShipment(input: CreateShipmentInput): Promise<{ awb: string; labelUrl?: string; providerRef?: string }>;
  generateLabel(awb: string): Promise<{ url: string }>;
  trackAWB(awb: string): Promise<NormalizedTrackingEvent[]>;
  cancelShipment(awb: string): Promise<void>;
  /** MUST verify webhook authenticity (secret/token/HMAC); throw on failure. */
  verifyWebhook(rawBody: string, headers: Headers): Promise<NormalizedTrackingEvent | null>;
}

export type CourierAdapterFactory = (ctx: {
  credentials: Record<string, string>;
  settings: Record<string, unknown>;
}) => CourierAdapter;
