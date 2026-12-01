import { getActiveIntegration, listActiveIntegrations } from "@/lib/integrations/store";
import type { CourierAdapter, CourierAdapterFactory, CourierProviderId } from "./types";
import { createShiprocketAdapter } from "./shiprocket";
import { createDelhiveryAdapter } from "./delhivery";

const factories: Record<CourierProviderId, CourierAdapterFactory> = {
  shiprocket: createShiprocketAdapter,
  delhivery: createDelhiveryAdapter,
};

export function isCourierProvider(p: string): p is CourierProviderId {
  return Object.prototype.hasOwnProperty.call(factories, p);
}

/** Returns the adapter for an ACTIVE courier integration, or null if unknown/inactive. */
export async function getCourierAdapter(provider: string): Promise<CourierAdapter | null> {
  if (!isCourierProvider(provider)) return null;
  const integ = await getActiveIntegration("COURIER", provider);
  if (!integ) return null;
  return factories[provider]({ credentials: integ.credentials, settings: integ.settings });
}

export async function listActiveCouriers(): Promise<CourierAdapter[]> {
  const rows = await listActiveIntegrations("COURIER");
  return rows
    .filter((r) => isCourierProvider(r.provider))
    .map((r) => factories[r.provider as CourierProviderId]({ credentials: r.credentials, settings: r.settings }));
}
