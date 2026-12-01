"use client";

import { useEffect, useRef, useState } from "react";

/** Header checkbox that toggles every `input[name=ids]` inside the nearest form and shows a live selected count. */
export function SelectAll({ formId }: { formId: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const form = document.getElementById(formId);
    if (!form) return;
    const boxes = () => Array.from(form.querySelectorAll<HTMLInputElement>("input[name=ids]"));
    const sync = () => {
      const all = boxes();
      const n = all.filter((b) => b.checked).length;
      setCount(n);
      if (ref.current) {
        ref.current.checked = all.length > 0 && n === all.length;
        ref.current.indeterminate = n > 0 && n < all.length;
      }
      form.querySelectorAll<HTMLElement>("[data-bulk-bar]").forEach((el) => el.classList.toggle("hidden", n === 0));
      form.querySelectorAll<HTMLElement>("[data-selected-count]").forEach((el) => (el.textContent = String(n)));
    };
    form.addEventListener("change", sync);
    sync();
    return () => form.removeEventListener("change", sync);
  }, [formId]);

  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={`Select all rows${count ? ` (${count} selected)` : ""}`}
      className="h-4 w-4 accent-[var(--accent)]"
      onChange={(e) => {
        const form = document.getElementById(formId);
        form?.querySelectorAll<HTMLInputElement>("input[name=ids]").forEach((b) => (b.checked = e.target.checked));
        form?.dispatchEvent(new Event("change", { bubbles: true }));
      }}
    />
  );
}
