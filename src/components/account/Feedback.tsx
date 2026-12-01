import { Alert } from "@/components/ui";
import type { FormState } from "@/lib/users/types";

/** Success/error banner for useActionState results. */
export function Feedback({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error) return <Alert tone="danger">{state.error}</Alert>;
  if (state.message) return <Alert tone="success">{state.message}</Alert>;
  return null;
}
