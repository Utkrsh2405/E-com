"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { TEMPLATE_PAGES } from "@/lib/templates/types";

/** Keeps a preview a preview: links between the template's pages work, everything else (shop links, forms) only explains itself. */
export function PreviewGuard({ id, children }: { id: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [note, setNote] = useState("");

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest("a");
      if (!a) return;
      const path = new URL(a.href, location.href).pathname;
      const page = path === "/" ? "home" : TEMPLATE_PAGES.find((p) => path === `/pages/${p}`);
      stop(e);
      // Inside the gallery the dialog switches the page, so its tabs stay in step.
      if (page && window.parent !== window) window.parent.postMessage({ templatePage: page }, location.origin);
      else if (page) router.push(`/template-preview/${id}/${page}`);
      else setNote("This link works in your live store.");
    };
    const onSubmit = (e: Event) => {
      stop(e);
      setNote("Forms work in your live store. Nothing was sent.");
    };
    el.addEventListener("click", onClick, true);
    el.addEventListener("submit", onSubmit, true);
    return () => {
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("submit", onSubmit, true);
    };
  }, [id, router]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(""), 3000);
    return () => clearTimeout(timer);
  }, [note]);

  return (
    <div ref={root} className="flex min-h-dvh flex-col">
      {children}
      <p role="status" className={note ? "fixed inset-x-0 bottom-6 z-50 mx-auto w-fit max-w-[90vw] rounded-lg bg-neutral-900 px-4 py-2.5 text-sm text-white shadow-lg" : "sr-only"}>{note}</p>
    </div>
  );
}
