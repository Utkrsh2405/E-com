"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Input } from "@/components/ui";
import { createCustomPage, ensureHomePage } from "@/lib/pages/actions";

export function NewPageForm() {
  const router = useRouter();
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      try {
        const r = await createCustomPage({ slug });
        if (r.ok) router.push(`/admin/pages/${r.id}`);
        else setError(r.error);
      } catch {
        setError("Request failed");
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
      <div>
        <Input
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="new-page-slug"
          maxLength={100}
          aria-label="New page slug"
          aria-invalid={error ? true : undefined}
          className="w-full min-w-0 sm:w-64"
        />
        {error && <p role="alert" className="mt-1 text-[13px] text-danger">{error}</p>}
      </div>
      <Button type="submit" loading={pending} disabled={!slug.trim()}>
        New page
      </Button>
    </form>
  );
}

export function CreateHomeButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await ensureHomePage();
          if (r.ok) router.push(`/admin/pages/${r.id}`);
        })
      }
    >
      Create home page layout
    </Button>
  );
}
