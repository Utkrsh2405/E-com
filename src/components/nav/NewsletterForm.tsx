"use client";

import { useActionState } from "react";
import { subscribeNewsletter } from "@/lib/site/newsletter-action";

/** Footer signup. Server Action validates, rate-limits and dedupes; the hidden "website" field is a honeypot. */
export function NewsletterForm({ title, description, buttonLabel, preview = false }: { title: string; description: string; buttonLabel: string; preview?: boolean }) {
  const [state, action, pending] = useActionState(subscribeNewsletter, undefined);
  return (
    <form
      action={action}
      onSubmit={preview ? (e) => e.preventDefault() : undefined}
      className="space-y-2"
      aria-label="Newsletter signup"
    >
      {title ? <p className="text-sm font-semibold">{title}</p> : null}
      {description ? <p className="text-sm opacity-70">{description}</p> : null}
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="nl-email">
          Email address
        </label>
        <input
          id="nl-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="you@example.com"
          className="h-10 min-w-0 flex-1 rounded-md border border-current/30 bg-transparent px-3 text-sm placeholder:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1"
        />
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <button type="submit" disabled={pending} className="h-10 shrink-0 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white disabled:opacity-60 dark:bg-white dark:text-neutral-900">
          {pending ? "..." : buttonLabel || "Subscribe"}
        </button>
      </div>
      <p role="status" aria-live="polite" className="min-h-4 text-xs">
        {state?.error ? <span className="text-red-600">{state.error}</span> : state?.ok ? <span className="text-green-700">{state.ok}</span> : null}
      </p>
    </form>
  );
}
