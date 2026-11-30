import { getPaymentAdapter } from "@/lib/payments/registry";
import { getCourierAdapter } from "@/lib/couriers/registry";
import type { CourierAdapter } from "@/lib/couriers/types";
import type { PaymentAdapter } from "@/lib/payments/types";

// Thin wrappers so call sites tolerate sync/async/null-returning registries.
export async function loadPaymentAdapter(id: string): Promise<PaymentAdapter | null> {
  try {
    return ((await getPaymentAdapter(id as Parameters<typeof getPaymentAdapter>[0])) as PaymentAdapter | null) ?? null;
  } catch {
    return null;
  }
}

export async function loadCourierAdapter(id: string): Promise<CourierAdapter | null> {
  try {
    return ((await getCourierAdapter(id as Parameters<typeof getCourierAdapter>[0])) as CourierAdapter | null) ?? null;
  } catch {
    return null;
  }
}
