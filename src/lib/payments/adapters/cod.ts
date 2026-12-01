import type { PaymentAdapterFactory } from "../types";

export const codFactory: PaymentAdapterFactory = () => ({
  id: "cod",
  label: "Cash on Delivery",
  async createPayment(input) {
    return { providerRef: `cod_${input.orderId}`, action: { type: "none" } };
  },
  async verifyWebhook() {
    throw new Error("COD has no webhooks");
  },
  async refund(providerRef) {
    // No money moves through us; refunds are handled manually.
    return { refundRef: `cod_refund_${providerRef}` };
  },
  async getStatus() {
    return "PENDING";
  },
});
