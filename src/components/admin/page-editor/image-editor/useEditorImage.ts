"use client";

import { useEffect, useState } from "react";
import { loadBitmap } from "./pipeline";

export type LoadedImage = { bitmap: ImageBitmap; naturalW: number; naturalH: number; bytes: number; type: string; downscaled: boolean };
export type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; image: LoadedImage };

/** Fetches `src` (same-origin, or cross-origin with CORS) into an untainted ImageBitmap. Closes the bitmap on unmount. */
export function useEditorImage(src: string): LoadState {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    let bmp: ImageBitmap | null = null;
    (async () => {
      let url: URL;
      try {
        url = new URL(src, window.location.href);
      } catch {
        throw new Error("This image URL is not valid.");
      }
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http(s) and site-relative images can be edited.");
      const external = url.origin !== window.location.origin;
      let res: Response;
      try {
        res = await fetch(url.toString(), { mode: "cors", credentials: external ? "omit" : "same-origin", cache: "force-cache" });
      } catch {
        throw new Error(
          external
            ? "This image is hosted on another site that does not allow editing in the browser (CORS). Use Replace > Upload to add a copy to your media library, then edit that copy."
            : "Could not download the image.",
        );
      }
      if (!res.ok) throw new Error(`Could not download the image (${res.status}).`);
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) throw new Error("That file is not an image.");
      const r = await loadBitmap(blob);
      bmp = r.bitmap;
      if (!alive) {
        r.bitmap.close();
        return;
      }
      setState({ status: "ready", image: { bitmap: r.bitmap, naturalW: r.naturalW, naturalH: r.naturalH, bytes: blob.size, type: blob.type, downscaled: r.downscaled } });
    })().catch((e: unknown) => {
      if (alive) setState({ status: "error", message: e instanceof Error ? e.message : "Could not load the image." });
    });
    return () => {
      alive = false;
      bmp?.close();
    };
  }, [src]);
  return state;
}
