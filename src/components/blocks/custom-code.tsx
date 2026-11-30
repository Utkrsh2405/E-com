"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CC_MESSAGE_TYPE, buildSrcDoc } from "./custom-code-doc";

/**
 * Renders admin-authored HTML/CSS/JS inside a sandboxed iframe. The sandbox deliberately omits `allow-same-origin`,
 * so the code runs in an opaque origin: no cookies, no storage, no parent DOM, no same-origin API calls as the visitor.
 * Code is NEVER injected into the parent document.
 */

export const MIN_AUTO_HEIGHT = 40;
export const MAX_AUTO_HEIGHT = 6000;
export const MIN_FIXED_HEIGHT = 100;
export const MAX_FIXED_HEIGHT = 2000;
const INITIAL_AUTO_HEIGHT = 150;
const DEBOUNCE_MS = 400;

const SANDBOX = "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox";

export type CustomCodeProps = {
  html: string;
  css: string;
  js: string;
  heightMode: "auto" | "fixed";
  height: number;
  title: string;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** First value renders immediately; later changes apply after `ms` of quiet (keeps the iframe from reloading per keystroke). */
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    if (Object.is(v, value)) return;
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, v, ms]);
  return v;
}

const noopSubscribe = () => () => {};

function randomId(): string {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function CustomCode({ html, css, js, heightMode, height, title }: CustomCodeProps) {
  const code = useMemo(() => ({ html, css, js }), [html, css, js]);
  const live = useDebounced(code, DEBOUNCE_MS);
  // Random per-instance id: null on the server and during hydration (identical markup), generated once on the client.
  const [holder] = useState<{ id: string | null }>(() => ({ id: null }));
  const id = useSyncExternalStore(
    noopSubscribe,
    () => (holder.id ??= randomId()),
    () => null,
  );
  const [reported, setReported] = useState(INITIAL_AUTO_HEIGHT);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!id || heightMode !== "auto") return;
    const onMessage = (e: MessageEvent) => {
      const win = frame.current?.contentWindow;
      if (!win || e.source !== win) return;
      const d = e.data as { type?: unknown; id?: unknown; h?: unknown } | null;
      if (!d || typeof d !== "object" || d.type !== CC_MESSAGE_TYPE || d.id !== id) return;
      if (typeof d.h !== "number" || !Number.isFinite(d.h)) return;
      setReported(clamp(Math.round(d.h), MIN_AUTO_HEIGHT, MAX_AUTO_HEIGHT));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id, heightMode]);

  const srcDoc = useMemo(() => (id ? buildSrcDoc({ ...live, id }) : ""), [live, id]);
  const h = heightMode === "fixed" ? clamp(Math.round(height) || 400, MIN_FIXED_HEIGHT, MAX_FIXED_HEIGHT) : reported;

  if (!id) return <div style={{ height: h }} aria-hidden="true" />;
  return (
    <iframe
      ref={frame}
      title={title || "Custom code"}
      sandbox={SANDBOX}
      srcDoc={srcDoc}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="block w-full border-0"
      style={{ height: h }}
    />
  );
}
