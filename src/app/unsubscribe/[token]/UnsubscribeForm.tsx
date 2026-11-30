"use client";

import { useActionState } from "react";
import { confirmUnsubscribe } from "@/lib/abandoned/unsubscribe";

export default function UnsubscribeForm({ token, maskedEmail }: { token: string; maskedEmail: string }) {
  const [state, action, pending] = useActionState(confirmUnsubscribe, undefined);
  if (state?.done) {
    return (
      <div role="status" className="space-y-2">
        <h1 className="text-xl font-semibold">You are unsubscribed</h1>
        <p className="text-sm text-muted">{maskedEmail} will no longer receive marketing or cart reminder emails from us. Order and account emails are not affected.</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <h1 className="text-xl font-semibold">Unsubscribe from emails</h1>
      <p className="text-sm text-muted">Stop marketing and cart reminder emails to {maskedEmail}? Order and account emails will still be sent.</p>
      <input type="hidden" name="token" value={token} />
      {state?.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <button type="submit" disabled={pending} className="h-10 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover disabled:opacity-60">
        {pending ? "Unsubscribing..." : "Confirm unsubscribe"}
      </button>
    </form>
  );
}
