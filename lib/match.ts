import type { PricedProperty } from "./prices";

/** Google names and OSM names rarely match exactly ("Holiday Inn Harrogate" vs "Holiday Inn"). */
export function matchProperty(
  osm: { name: string; lat: number; lon: number },
  priced: PricedProperty[],
): PricedProperty | undefined {
  const target = simplify(osm.name);
  let best: { p: PricedProperty; score: number } | undefined;

  for (const p of priced) {
    const name = simplify(p.name);
    // A shared name is required: proximity alone attached the wrong prices in testing.
    const nameScore = nameSignal(target, name);
    if (!nameScore) continue;

    let score = nameScore;
    if (typeof p.lat === "number" && typeof p.lon === "number") {
      const dLat = Math.abs(p.lat - osm.lat);
      const dLon = Math.abs(p.lon - osm.lon);
      if (dLat < 0.001 && dLon < 0.0015) score += 3;
      else if (dLat < 0.004 && dLon < 0.006) score += 1;
    }
    if (!best || score > best.score) best = { p, score };
  }
  return best?.p;
}

function nameSignal(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 4;
  if (a.includes(b) || b.includes(a)) return 3;
  const long = (s: string) => s.split(" ").filter((t) => t.length >= 4);
  const shared = long(a).filter((t) => long(b).includes(t));
  return shared.length ? 2 : 0;
}

function simplify(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\b(hotel|the|by|inn|and|spa|suites?)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
