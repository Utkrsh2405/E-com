"use client";

import { useActionState } from "react";
import type { ProviderView } from "../load";
import { ProviderCardView } from "../provider-fields";
import { saveAiIntegration } from "./actions";

export default function AiCard({ p }: { p: ProviderView }) {
  const [state, action, pending] = useActionState(saveAiIntegration, undefined);
  return <ProviderCardView p={p} action={action} state={state} pending={pending} />;
}
