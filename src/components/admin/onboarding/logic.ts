export type SetupStep = { id: string; title: string; description: string; href: string; done: boolean };

export function progress(steps: Pick<SetupStep, "done">[]): { done: number; total: number; pct: number } {
  const total = steps.length;
  const done = steps.filter((s) => s.done).length;
  return { done, total, pct: total === 0 ? 100 : Math.round((done / total) * 100) };
}

export const SETUP_KEY = "setup-guide";
export const parseDismissed = (v: unknown): boolean => !!v && typeof v === "object" && (v as { dismissed?: unknown }).dismissed === true;
