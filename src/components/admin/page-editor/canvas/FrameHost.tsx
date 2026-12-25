"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const BASE_CSS = `
html,body{margin:0;padding:0;background:var(--background);color:var(--foreground)}
body{min-height:100vh;overflow-x:hidden}
iframe,video{pointer-events:none!important}
[data-pe-root] a,[data-pe-root] button{cursor:default}
[data-pe-root] ::selection{background:rgba(15,92,77,.25)}
[data-pe-dragging] *{cursor:grabbing!important}
@keyframes pe-flash{0%{box-shadow:inset 0 0 0 9999px rgba(15,92,77,.22)}100%{box-shadow:inset 0 0 0 9999px rgba(15,92,77,0)}}
[data-pe-flash]{animation:pe-flash 1.1s ease-out 1}
@media (prefers-reduced-motion:reduce){[data-pe-flash]{animation:none}}
`;

function syncStyles(from: Document, to: Document) {
  const head = to.head;
  head.querySelectorAll("[data-pe-copied]").forEach((n) => n.remove());
  from.head.querySelectorAll("link[rel='stylesheet'], style").forEach((n) => {
    const c = n.cloneNode(true) as HTMLElement;
    c.setAttribute("data-pe-copied", "");
    head.insertBefore(c, head.firstChild?.nextSibling ?? null);
  });
}

type Props = {
  width: number;
  height: number;
  scale: number;
  title: string;
  children: ReactNode;
  /** Called with the frame document whenever it (re)initialises, and with null when it goes away. */
  onDoc?: (doc: Document | null) => void;
};

/**
 * Renders its children inside a same-origin iframe so the blocks' media queries (tablet <= 1023px, mobile <= 639px)
 * react to the previewed device width, exactly like the storefront. React portals keep context/state shared.
 * The iframe is CSS-scaled for zoom; pointer coordinates inside it stay in unscaled CSS pixels.
 */
export function FrameHost({ width, height, scale, title, children, onDoc }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const onDocRef = useRef(onDoc);
  useEffect(() => {
    onDocRef.current = onDoc;
  });

  const init = useCallback(() => {
    const doc = ref.current?.contentDocument;
    if (!doc || !doc.body) return;
    const parentRoot = document.documentElement;
    doc.documentElement.className = parentRoot.className.replace(/\bdark\b/g, "").trim();
    doc.documentElement.setAttribute("data-store-theme", "light"); // the canvas always shows the light store
    doc.documentElement.lang = parentRoot.lang || "en";
    doc.body.className = document.body.className;
    syncStyles(document, doc);
    let own = doc.getElementById("pe-base");
    if (!own) {
      own = doc.createElement("style");
      own.id = "pe-base";
      doc.head.appendChild(own);
    }
    own.textContent = BASE_CSS;
    setBody(doc.body);
    onDocRef.current?.(doc);
  }, []);

  // Keep copied stylesheets in sync when the admin page adds styles (dev HMR, lazy CSS).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const mo = new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => {
        const doc = ref.current?.contentDocument;
        if (doc?.head) syncStyles(document, doc);
      }, 200);
    });
    mo.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      clearTimeout(t);
      mo.disconnect();
    };
  }, []);

  useEffect(
    () => () => {
      onDocRef.current?.(null);
    },
    [],
  );

  return (
    <>
      <iframe
        ref={ref}
        title={title}
        srcDoc="<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'></head><body></body></html>"
        onLoad={init}
        tabIndex={-1}
        style={{ width, height, border: 0, display: "block", background: "#fff", transform: `scale(${scale})`, transformOrigin: "0 0" }}
      />
      {body ? createPortal(children, body) : null}
    </>
  );
}
