export type PaymentProviderId = "razorpay" | "stripe" | "cashfree" | "cod";

export interface CreatePaymentInput {
  orderId: string;
  orderNumber: number;
  amountPaise: number;
  currency: string;
  customer: { email: string; phone?: string; name?: string };
  returnUrl: string;
}

export interface CreatePaymentResult {
  providerRef: string; // provider's order/session id
  // What the client needs to continue: redirect, or SDK params (e.g. Razorpay key + order id).
  action: { type: "redirect"; url: string } | { type: "sdk"; params: Record<string, string | number> } | { type: "none" };
}

export type NormalizedPaymentEvent = {
  providerRef: string;
  status: "CAPTURED" | "FAILED" | "REFUNDED";
  amountPaise?: number;
  raw: unknown;
};

export interface PaymentAdapter {
  id: PaymentProviderId;
  /** Human label shown at checkout. */
  label: string;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  /** MUST verify the HMAC/signature; throw on failure. Returns null for events we ignore. */
  verifyWebhook(rawBody: string, headers: Headers): Promise<NormalizedPaymentEvent | null>;
  refund(providerRef: string, amountPaise: number): Promise<{ refundRef: string }>;
  getStatus(providerRef: string): Promise<"PENDING" | "CAPTURED" | "FAILED" | "REFUNDED">;
}

/** Factory receives decrypted credentials + non-secret settings from IntegrationConfig. */
export type PaymentAdapterFactory = (ctx: {
  credentials: Record<string, string>;
  settings: Record<string, unknown>;
}) => PaymentAdapter;
