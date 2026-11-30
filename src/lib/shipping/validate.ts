import { normState, REST_OF_WORLD, type ZoneRec } from "./match";

export type ZoneWarning = { zoneId: string | null; level: "warning" | "info"; message: string };

/** Config sanity checks shown in the admin: overlapping zones, empty zones, missing rest-of-world coverage. */
export function validateZones(zones: ZoneRec[]): ZoneWarning[] {
  const out: ZoneWarning[] = [];
  const active = zones.filter((z) => z.isActive);
  for (const z of zones) {
    if (z.rates.length === 0) out.push({ zoneId: z.id, level: "warning", message: `"${z.name}" has no rates, so it never offers shipping.` });
    else if (z.isActive && !z.rates.some((r) => r.isActive)) out.push({ zoneId: z.id, level: "warning", message: `"${z.name}" has no active rates.` });
  }
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const aS = a.states.map(normState);
      const bS = b.states.map(normState);
      for (const c of a.countries.filter((x) => b.countries.includes(x))) {
        const overlap =
          aS.length === 0 && bS.length === 0 ? true : aS.length === 0 || bS.length === 0 ? false : aS.some((s) => bS.includes(s));
        if (overlap) {
          const where = c === REST_OF_WORLD ? "Rest of world" : c;
          out.push({ zoneId: a.id, level: "warning", message: `"${a.name}" and "${b.name}" both cover ${where}${aS.length ? " (same states)" : ""}; the one listed first wins.` });
        }
      }
    }
  }
  if (!active.some((z) => z.countries.includes(REST_OF_WORLD))) {
    out.push({ zoneId: null, level: "info", message: "No 'Rest of world' zone: customers outside your listed countries cannot check out." });
  }
  return out;
}
