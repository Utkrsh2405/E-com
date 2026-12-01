export type OrderView = { name: string; query: string };

export function parseViews(v: unknown): OrderView[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is OrderView => !!x && typeof x.name === "string" && typeof x.query === "string")
    .map((x) => ({ name: x.name.slice(0, 40), query: x.query.slice(0, 500) }))
    .slice(0, 20);
}
