import { useEffect, useRef } from "react";

/** Ref that always holds the latest value (updated after commit, safe to read in handlers and async callbacks). */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
