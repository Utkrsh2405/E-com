import { getActiveIntegration, listActiveIntegrations } from "@/lib/integrations/store";
import type { PaymentAdapter, PaymentAdapterFactory, PaymentProviderId } from "./types";
import { cashfreeFactory } from "./adapters/cashfree";
import { codFactory } from "./adapters/cod";
import { razorpayFactory } from "./adapters/razorpay";
import { stripeFactory } from "./adapters/stripe";

const factories: Record<PaymentProviderId, PaymentAdapterFactory> = {
  razorpay: razorpayFactory,
  stripe: stripeFactory,
  cashfree: cashfreeFactory,
  cod: codFactory,
};

export function isPaymentProvider(p: string): p is PaymentProviderId {
  return Object.hasOwn(factories, p);
}

/** Loads credentials for an ACTIVE integration; throws if unknown or inactive. Server-only. */
export async function getPaymentAdapter(provider: string): Promise<PaymentAdapter> {
  if (!isPaymentProvider(provider)) throw new Error(`Unknown payment provider: ${provider}`);
  const integ = await getActiveIntegration("PAYMENT", provider);
  if (!integ) throw new Error(`Payment provider "${provider}" is not active`);
  return factories[provider]({ credentials: integ.credentials, settings: integ.settings });
}

/** Active payment methods for checkout (COD only if its integration is active). Never exposes credentials. */
export async function listPaymentMethods(): Promise<{ id: PaymentProviderId; label: string }[]> {
  const active = await listActiveIntegrations("PAYMENT");
  const out: { id: PaymentProviderId; label: string }[] = [];
  for (const i of active) {
    if (!isPaymentProvider(i.provider)) continue;
    const a = factories[i.provider]({ credentials: i.credentials, settings: i.settings });
    out.push({ id: a.id, label: a.label });
  }
  return out;
}
