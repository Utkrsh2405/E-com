"use client";

import { useActionState } from "react";
import { submitContact } from "@/lib/site/contact-action";

export function ContactForm() {
  const [state, action, pending] = useActionState(submitContact, undefined);
  return (
    <form action={action} className="space-y-4" aria-label="Contact us">
      <div>
        <label htmlFor="contact-name" className="mb-1 block text-sm font-medium">Name</label>
        <input id="contact-name" name="name" required maxLength={120} autoComplete="name"
          className="h-10 w-full rounded-md border border-neutral-300 bg-transparent px-3 text-sm dark:border-neutral-700" />
      </div>
      <div>
        <label htmlFor="contact-email" className="mb-1 block text-sm font-medium">Email</label>
        <input id="contact-email" name="email" type="email" required maxLength={254} autoComplete="email"
          className="h-10 w-full rounded-md border border-neutral-300 bg-transparent px-3 text-sm dark:border-neutral-700" />
      </div>
      <div>
        <label htmlFor="contact-message" className="mb-1 block text-sm font-medium">Message</label>
        <textarea id="contact-message" name="message" required maxLength={5000} rows={6}
          className="w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700" />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <button type="submit" disabled={pending}
        className="h-10 rounded-md bg-neutral-900 px-5 text-sm font-medium text-white disabled:opacity-60 dark:bg-white dark:text-neutral-900">
        {pending ? "Sending…" : "Send message"}
      </button>
      <p role="status" aria-live="polite" className="min-h-4 text-sm">
        {state?.error ? <span className="text-red-600">{state.error}</span> : state?.ok ? <span className="text-green-700">{state.ok}</span> : null}
      </p>
    </form>
  );
}
