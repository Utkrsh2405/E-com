"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PopMenu } from "./PopMenu";

/** The "..." menu on a page card in the pages list. */
export function PageCardMenu({ id, url, published, name }: { id: string; url: string; published: boolean; name: string }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  return (
    <>
      <PopMenu
        label={`More options for ${name}`}
        width={260}
        groups={[
          {
            items: [
              { label: "Use a ready-made design", desc: "Start this page from a design.", icon: "template", onSelect: () => router.push(`/admin/pages/${id}?design=1`) },
              ...(published ? [{ label: "View live page", desc: "Opens in a new tab.", icon: "eye", href: url }] : []),
              {
                label: "Copy page address",
                desc: url,
                icon: "link",
                onSelect: () => {
                  const full = `${window.location.origin}${url}`;
                  navigator.clipboard?.writeText(full).then(
                    () => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2500);
                    },
                    () => {},
                  );
                },
              },
            ],
          },
        ]}
        trigger={({ props }) => (
          <button type="button" title="More options" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-strong bg-surface text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" {...props}>
            <span aria-hidden="true" className="text-xl leading-none">
              ...
            </span>
          </button>
        )}
      />
      <span role="status" className="sr-only">
        {copied ? "Page address copied" : ""}
      </span>
    </>
  );
}
