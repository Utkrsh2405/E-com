"use client";

import { useActionState } from "react";
import { saveIntegration } from "@/lib/integrations/actions";
import type { ProviderView } from "./load";
import { ProviderCardView } from "./provider-fields";

export default function ProviderCard({ p }: { p: ProviderView }) {
  const [state, action, pending] = useActionState(saveIntegration, undefined);
  return <ProviderCardView p={p} action={action} state={state} pending={pending} includeCategory />;
}
