"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setMarketCountry } from "@/app/api/market/actions";

export type CountryOption = { iso2: string; name: string; flag: string; currency: string };

/**
 * Compact flag + currency button opening a searchable country/currency dialog.
 * Selecting a country calls the setMarketCountry Server Action (validated server-side), then router.refresh().
 */
export function CountrySwitcher({ current, options, className }: { current: CountryOption; options: CountryOption[]; className?: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return options.filter((o) => !s || o.name.toLowerCase().includes(s) || o.currency.toLowerCase().includes(s) || o.iso2.toLowerCase() === s);
  }, [q, options]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onClose = () => setQ("");
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  const open = () => {
    setError(null);
    dialog.current?.showModal();
    search.current?.focus();
  };
  const choose = (iso2: string) =>
    start(async () => {
      setError(null);
      const r = await setMarketCountry(iso2);
      if (!r.ok) return setError(r.error);
      dialog.current?.close();
      router.refresh();
    });

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        aria-label={`Country and currency: ${current.name}, ${current.currency}. Change`}
        className={className ?? "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"}
      >
        <span aria-hidden>{current.flag}</span>
        <span className="font-medium">{current.currency}</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="country-switcher-title"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 id="country-switcher-title" className="text-base font-semibold">
            Shipping country and currency
          </h2>
          <button type="button" aria-label="Close" className="rounded-md px-2 py-1 text-muted hover:bg-surface-muted" onClick={() => dialog.current?.close()}>
            x
          </button>
        </div>
        <div className="p-4">
          <input
            ref={search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search country or currency"
            aria-label="Search countries"
            className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
          />
          {error && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {error}
            </p>
          )}
          <ul className="mt-3 max-h-72 overflow-y-auto rounded-lg border border-border" aria-busy={pending}>
            {list.map((o) => (
              <li key={o.iso2}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => choose(o.iso2)}
                  aria-current={o.iso2 === current.iso2 ? "true" : undefined}
                  className={"flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-surface-muted disabled:opacity-60 " + (o.iso2 === current.iso2 ? "bg-accent-soft text-accent-soft-foreground" : "")}
                >
                  <span aria-hidden className="text-lg">
                    {o.flag}
                  </span>
                  <span className="flex-1">{o.name}</span>
                  <span className="text-xs text-muted">{o.currency}</span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No matching countries</li>}
          </ul>
        </div>
      </dialog>
    </>
  );
}
