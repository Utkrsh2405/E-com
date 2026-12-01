"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { STARTERS } from "@/components/blocks/starters";
import { Button, Input, Select } from "@/components/ui";
import { createCustomPage } from "@/lib/pages/actions";
import { applyStarter } from "@/lib/pages/revision-actions";
import { Overlay } from "./Overlay";
import { plainCreateError, slugProblem, slugify } from "./slug";

/** "New page": a title and a starting design. The address is made from the title. */
export function NewPageButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        New page
      </Button>
      {open && <NewPageDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function NewPageDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [starter, setStarter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const starterId = useId();
  const slug = slugify(title);
  const problem = title.trim() ? slugProblem(slug) : null;
  const pageStarters = STARTERS.filter((s) => s.kind === "page");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = slugProblem(slug);
    if (p) return setError(p);
    setBusy(true);
    setError(null);
    try {
      const r = await createCustomPage({ slug });
      if (!r.ok) {
        setError(plainCreateError(r.error));
        setBusy(false);
        return;
      }
      if (starter) await applyStarter(r.id, starter); // best effort: the page exists either way
      router.push(`/admin/pages/${r.id}`);
    } catch {
      setError("Something went wrong. Please try again.");
      setBusy(false);
    }
  };

  return (
    <Overlay title="New page" size="max-w-md" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 p-4">
        <div>
          <label htmlFor={titleId} className="mb-1 block text-[13px] font-medium">
            What is this page called?
          </label>
          <Input id={titleId} value={title} maxLength={100} placeholder="e.g. About us" onChange={(e) => setTitle(e.target.value)} aria-invalid={problem || error ? true : undefined} className="h-11 text-base" />
          <p className="mt-1 text-[13px] text-muted">{slug ? `Web address: /pages/${slug}` : "The web address is made from the name."}</p>
        </div>
        <div>
          <label htmlFor={starterId} className="mb-1 block text-[13px] font-medium">
            Start from a design (optional)
          </label>
          <Select id={starterId} value={starter} onChange={(e) => setStarter(e.target.value)} className="h-11 text-base">
            <option value="">Blank page</option>
            {pageStarters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        {(problem || error) && (
          <p role="alert" className="text-[13px] text-danger">
            {error ?? problem}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!slug}>
            Create page
          </Button>
        </div>
      </form>
    </Overlay>
  );
}
