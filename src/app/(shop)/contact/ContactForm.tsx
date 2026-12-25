"use client";

import { useActionState } from "react";
import { submitContact } from "@/lib/site/contact-action";

export function ContactForm() {
  const [state, action, pending] = useActionState(submitContact, undefined);
  return (
    <form action={action} className="space-y-4" aria-label="Contact us">
      <div>
        <label htmlFor="contact-name" className="mb-1.5 block text-sm font-medium">Name</label>
        <input id="contact-name" name="name" required maxLength={120} autoComplete="name"
          className="h-11 w-full rounded-lg border border-border-strong bg-surface text-text shadow-card px-3 text-sm" />
      </div>
      <div>
        <label htmlFor="contact-email" className="mb-1.5 block text-sm font-medium">Email</label>
        <input id="contact-email" name="email" type="email" required maxLength={254} autoComplete="email"
          className="h-11 w-full rounded-lg border border-border-strong bg-surface text-text shadow-card px-3 text-sm" />
      </div>
      <div>
        <label htmlFor="contact-message" className="mb-1.5 block text-sm font-medium">Message</label>
        <textarea id="contact-message" name="message" required maxLength={5000} rows={6}
          className="w-full rounded-lg border border-border-strong bg-surface text-text shadow-card px-3 py-2 text-sm" />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <button type="submit" disabled={pending}
        className="h-11 rounded-lg bg-accent transition-colors hover:bg-accent-hover px-5 text-sm font-medium text-accent-foreground disabled:opacity-60">
        {pending ? "Sending…" : "Send message"}
      </button>
      <p role="status" aria-live="polite" className="min-h-4 text-sm">
        {state?.error ? <span className="text-danger">{state.error}</span> : state?.ok ? <span className="text-success">{state.ok}</span> : null}
      </p>
    </form>
  );
}
