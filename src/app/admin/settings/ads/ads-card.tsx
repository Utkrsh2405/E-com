"use client";

import { useActionState } from "react";
import type { ProviderView } from "../load";
import { ProviderCardView } from "../provider-fields";
import { saveAdsIntegration } from "./actions";

export default function AdsCard({ p }: { p: ProviderView }) {
  const [state, action, pending] = useActionState(saveAdsIntegration, undefined);
  return <ProviderCardView p={p} action={action} state={state} pending={pending} />;
}
