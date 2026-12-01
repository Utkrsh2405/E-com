"use client";

import { useEffect, useState } from "react";

/** Renders copyright text, substituting {year} after mount (prerender-safe: no Date at render time). */
export function CopyrightText({ text }: { text: string }) {
  const [year, setYear] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setYear(String(new Date().getUTCFullYear()));
  }, []);
  return <>{text.replace(/\{year\}/gi, year ?? "")}</>;
}
