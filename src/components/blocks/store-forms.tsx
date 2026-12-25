"use client";

import dynamic from "next/dynamic";
import { useActionState } from "react";
import { subscribeNewsletter } from "@/lib/site/newsletter-action";

const ContactFields = dynamic(() => import("@/app/(shop)/contact/ContactForm").then((m) => m.ContactForm));

/** The store's own contact form inside a page block. In the page editor it is shown but cannot be sent. */
export function StoreContactForm({ disabled }: { disabled: boolean }) {
  return (
    <fieldset disabled={disabled} className="m-0 min-w-0 border-0 p-0">
      <ContactFields />
    </fieldset>
  );
}

/** Newsletter field that saves to the store's own subscriber list (Admin > Marketing). */
export function StoreNewsletterForm({ id, placeholder, buttonLabel, buttonClass }: { id: string; placeholder: string; buttonLabel: string; buttonClass: string }) {
  const [state, action, pending] = useActionState(subscribeNewsletter, undefined);
  return (
    <form action={action} className="mx-auto mt-5 max-w-md" aria-label="Newsletter signup">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor={id}>Email address</label>
        <input id={id} name="email" type="email" required maxLength={254} autoComplete="email" placeholder={placeholder} className="min-w-0 flex-1 rounded-lg border border-current/40 bg-transparent px-4 py-2.5 text-sm placeholder:text-current focus-visible:outline-2 focus-visible:outline-offset-1" />
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <button type="submit" disabled={pending} className={`${buttonClass} disabled:opacity-60`}>{pending ? "Joining…" : buttonLabel}</button>
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-sm font-medium">{state?.error ?? state?.ok}</p>
    </form>
  );
}
