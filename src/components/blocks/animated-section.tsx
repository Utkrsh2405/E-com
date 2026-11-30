"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Wrapper section for blocks with an entrance animation. The scoped stylesheet (style-css.ts) hides the section only
 * while `data-anim` is set and `data-in` is not, and only when the user has not asked for reduced motion.
 * Without JavaScript nothing is ever hidden (the attributes are added after mount).
 */
export function AnimatedSection({
  id,
  className,
  style,
  once,
  children,
}: {
  id?: string;
  className?: string;
  style?: CSSProperties;
  once: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;
    const rect = el.getBoundingClientRect();
    const visibleNow = rect.top < window.innerHeight && rect.bottom > 0;
    el.setAttribute("data-anim", "");
    if (visibleNow) {
      // Already on screen: reveal on the next frame so the transition still plays.
      requestAnimationFrame(() => el.setAttribute("data-in", ""));
      if (once) return () => el.removeAttribute("data-anim");
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            el.setAttribute("data-in", "");
            if (once) io.unobserve(el);
          } else if (!once) {
            el.removeAttribute("data-in");
          }
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      el.removeAttribute("data-anim");
      el.removeAttribute("data-in");
    };
  }, [once]);
  return (
    <section ref={ref} id={id} className={className} style={style}>
      {children}
    </section>
  );
}
