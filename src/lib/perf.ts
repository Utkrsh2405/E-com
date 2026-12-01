/** Dev-only timing helper: logs only when PERF_LOG=1, otherwise just calls fn. */
export async function withTiming<T>(label: string, fn: () => Promise<T>): Promise<T> {
  if (process.env.PERF_LOG !== "1") return fn();
  const t = performance.now();
  try {
    return await fn();
  } finally {
    console.log(`[perf] ${label} ${(performance.now() - t).toFixed(1)}ms`);
  }
}
