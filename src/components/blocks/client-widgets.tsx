"use client";
/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** Interactive pieces for the advanced blocks. All props are pre-validated by the block schemas; these render on the server first. */

const pad2 = (n: number) => String(n).padStart(2, "0");

export function CountdownClient({ target, doneText, labels }: { target: string; doneText: string; labels: [string, string, string, string] }) {
  const end = Date.parse(target);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  const left = now === null || !Number.isFinite(end) ? null : Math.max(0, end - now);
  if (left === 0 && doneText) return <p className="text-center text-xl font-semibold" role="status">{doneText}</p>;
  const s = Math.floor((left ?? 0) / 1000);
  const vals = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
  return (
    <div className="flex flex-wrap justify-center gap-3 sm:gap-5" role="timer" aria-label={left === null ? "Countdown" : `${vals[0]} days ${vals[1]} hours ${vals[2]} minutes left`}>
      {vals.map((v, i) => (
        <div key={i} className="flex min-w-[4.25rem] flex-col items-center rounded-xl bg-current/5 px-3 py-3 ring-1 ring-current/15 sm:min-w-[5.5rem]">
          <span className="text-3xl font-bold tabular-nums sm:text-4xl">{left === null ? "--" : pad2(v)}</span>
          <span className="mt-1 text-xs uppercase tracking-wide opacity-70">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export function CouponClient({ code, copyLabel, copiedLabel }: { code: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable: the code stays selectable */
    }
  }
  return (
    <div className="inline-flex items-stretch overflow-hidden rounded-lg ring-2 ring-current/30">
      <code className="select-all px-4 py-2 font-mono text-lg font-bold tracking-widest" style={{ borderRight: "2px dashed currentColor" }}>{code}</code>
      <button type="button" onClick={copy} className="bg-[var(--theme-primary,#4f46e5)] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2">
        <span aria-live="polite">{copied ? copiedLabel : copyLabel}</span>
      </button>
    </div>
  );
}

/** Without a form address the block is a preview only: Enter must not navigate. */
export function NewsletterForm({ action, className, children }: { action: string | null; className?: string; children: ReactNode }) {
  if (action)
    return (
      <form action={action} method="post" className={className}>
        {children}
      </form>
    );
  return (
    <form onSubmit={(e) => e.preventDefault()} className={className}>
      {children}
    </form>
  );
}

export function TabsClient({ labels, panels }: { labels: string[]; panels: ReactNode[] }) {
  const [active, setActive] = useState(0);
  const uid = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const go = (i: number) => {
    const n = (i + labels.length) % labels.length;
    setActive(n);
    refs.current[n]?.focus();
  };
  return (
    <div>
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-current/15">
        {labels.map((l, i) => (
          <button
            key={i}
            role="tab"
            type="button"
            id={`${uid}-t${i}`}
            ref={(el) => {
              refs.current[i] = el;
            }}
            aria-selected={active === i}
            aria-controls={`${uid}-p${i}`}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                go(active + 1);
              }
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                go(active - 1);
              }
              if (e.key === "Home") {
                e.preventDefault();
                go(0);
              }
              if (e.key === "End") {
                e.preventDefault();
                go(labels.length - 1);
              }
            }}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${active === i ? "border-[var(--theme-primary,#4f46e5)] opacity-100" : "border-transparent opacity-60 hover:opacity-100"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {panels.map((p, i) => (
        <div key={i} role="tabpanel" id={`${uid}-p${i}`} aria-labelledby={`${uid}-t${i}`} hidden={active !== i} className="pt-5">
          {p}
        </div>
      ))}
    </div>
  );
}

export function BeforeAfterClient({ before, after, beforeAlt, afterAlt, beforeLabel, afterLabel, aspect }: { before: string; after: string; beforeAlt: string; afterAlt: string; beforeLabel: string; afterLabel: string; aspect: string }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="relative mx-auto w-full max-w-4xl select-none overflow-hidden rounded-xl" style={{ aspectRatio: aspect }}>
      <img src={after} alt={afterAlt} className="absolute inset-0 h-full w-full object-cover" loading="lazy" draggable={false} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt={beforeAlt} className="h-full w-full object-cover" loading="lazy" draggable={false} />
      </div>
      {beforeLabel && <span className="absolute left-3 top-3 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{beforeLabel}</span>}
      {afterLabel && <span className="absolute right-3 top-3 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{afterLabel}</span>}
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Reveal before and after image"
        className="peer absolute inset-0 z-10 h-full w-full cursor-ew-resize opacity-0"
      />
      <div className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-white shadow peer-focus-visible:[&>span]:ring-4 peer-focus-visible:[&>span]:ring-[var(--theme-primary,#4f46e5)]" style={{ left: `${pos}%` }}>
        <span className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-sm text-black shadow-lg" aria-hidden="true">&#8596;</span>
      </div>
    </div>
  );
}

export type Hotspot = { x: number; y: number; title: string; text: string; href: string };

export function HotspotsClient({ src, alt, spots, aspect }: { src: string; alt: string; spots: Hotspot[]; aspect: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const cur = open !== null ? spots[open] : null;
  return (
    <div>
      <div className="relative mx-auto w-full max-w-4xl overflow-hidden rounded-xl" style={{ aspectRatio: aspect }}>
        <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
        {spots.map((s, i) => (
          <button
            key={i}
            type="button"
            aria-label={s.title || `Hotspot ${i + 1}`}
            aria-expanded={open === i}
            onClick={() => setOpen(open === i ? null : i)}
            className="absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-sm font-bold text-black shadow-lg ring-4 ring-white/50 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
          >
            {open === i ? "×" : i + 1}
          </button>
        ))}
      </div>
      {cur && (
        <div className="mx-auto mt-4 max-w-4xl rounded-xl p-4 ring-1 ring-current/15" role="region" aria-live="polite">
          {cur.title && <h3 className="font-semibold">{cur.title}</h3>}
          {cur.text && <p className="mt-1 text-sm opacity-80">{cur.text}</p>}
          {cur.href && (
            <a href={cur.href} className="mt-2 inline-block text-sm font-medium underline">
              View
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export type Slide = { quote: string; name: string; role: string };

export function SliderClient({ slides, auto }: { slides: Slide[]; auto: boolean }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = slides.length;
  useEffect(() => {
    if (!auto || paused || n < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6000);
    return () => clearInterval(t);
  }, [auto, paused, n]);
  const s = slides[Math.min(i, n - 1)];
  if (!s) return null;
  return (
    <div className="mx-auto max-w-3xl text-center" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <figure aria-live={auto && !paused && n > 1 ? "off" : "polite"} className="m-0 min-h-[10rem]">
        <blockquote className="m-0 text-xl leading-relaxed sm:text-2xl">&ldquo;{s.quote}&rdquo;</blockquote>
        <figcaption className="mt-5 text-sm">
          <span className="font-semibold">{s.name}</span>
          {s.role && <span className="opacity-70"> &middot; {s.role}</span>}
        </figcaption>
      </figure>
      {n > 1 && (
        <div className="mt-5 flex items-center justify-center gap-3">
          <button type="button" aria-label="Previous testimonial" onClick={() => setI((i - 1 + n) % n)} className="h-9 w-9 rounded-full ring-1 ring-current/25 hover:bg-current/10">&#8249;</button>
          <div className="flex gap-1.5">
            {slides.map((_, k) => (
              <button key={k} type="button" aria-label={`Show testimonial ${k + 1}`} aria-current={k === i} onClick={() => setI(k)} className={`h-2 w-2 rounded-full bg-current ${k === i ? "opacity-90" : "opacity-25"}`} />
            ))}
          </div>
          <button type="button" aria-label="Next testimonial" onClick={() => setI((i + 1) % n)} className="h-9 w-9 rounded-full ring-1 ring-current/25 hover:bg-current/10">&#8250;</button>
        </div>
      )}
    </div>
  );
}
