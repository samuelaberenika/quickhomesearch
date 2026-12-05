/**
 * "How close is it to…" — the nearest of each amenity around a point.
 *
 * One Overpass query unions every chosen category, so a lookup costs a single request
 * however many categories are picked. Distances are computed here and only the nearest
 * per category is kept, which is what the question actually asks.
 *
 * This module stays dependency-free on purpose: the caller injects the query runner
 * (`run`), so the browser can try Overpass itself and fall back to our server route.
 */

export type NearbyCategory = {
  id: string;
  label: string;
  /** The OSM tag this category reads. */
  key: string;
  /** Accepted values of that tag. */
  values: string[];
};

export const NEARBY_CATEGORIES: NearbyCategory[] = [
  { id: "rail", label: "Train station", key: "railway", values: ["station", "halt"] },
  { id: "bus_stop", label: "Bus stop", key: "highway", values: ["bus_stop"] },
  { id: "bus_station", label: "Bus station", key: "amenity", values: ["bus_station"] },
  { id: "town_centre", label: "Town or village centre", key: "place", values: ["town", "city", "village", "suburb"] },
  { id: "supermarket", label: "Supermarket", key: "shop", values: ["supermarket"] },
  { id: "convenience", label: "Corner shop", key: "shop", values: ["convenience"] },
  { id: "fuel", label: "Petrol station", key: "amenity", values: ["fuel"] },
  { id: "pharmacy", label: "Pharmacy", key: "amenity", values: ["pharmacy"] },
  { id: "hospital", label: "Hospital or clinic", key: "amenity", values: ["hospital", "clinic"] },
  { id: "restaurant", label: "Restaurant", key: "amenity", values: ["restaurant"] },
  { id: "cafe", label: "Café", key: "amenity", values: ["cafe"] },
  { id: "park", label: "Park", key: "leisure", values: ["park"] },
  { id: "atm", label: "Cash machine", key: "amenity", values: ["atm"] },
  { id: "post_office", label: "Post office", key: "amenity", values: ["post_office"] },
  { id: "school", label: "School", key: "amenity", values: ["school"] },
];

/** What a search checks unless the reader changes it. */
export const DEFAULT_NEARBY = ["rail", "bus_stop", "supermarket", "fuel", "town_centre"];

export type NearbyHit = {
  categoryId: string;
  label: string;
  name: string | null;
  distanceKm: number;
};

type Element = {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export function buildNearbyQuery(
  lat: number,
  lon: number,
  radiusM: number,
  categories: NearbyCategory[],
): string {
  const around = `(around:${Math.round(radiusM)},${lat.toFixed(6)},${lon.toFixed(6)})`;
  const parts = categories.map((cat) =>
    cat.values.length === 1
      ? `nwr["${cat.key}"="${cat.values[0]}"]${around};`
      : `nwr["${cat.key}"~"^(${cat.values.join("|")})$"]${around};`,
  );
  // 400 is a ceiling, not a target: in a dense city the bus stops alone could fill it,
  // which is why the radius stays small — the nearest of each is the whole question.
  return `[out:json][timeout:25];(${parts.join("")});out center tags 400;`;
}

/** Keep the nearest element per category. */
export function parseNearby(
  elements: Element[],
  lat: number,
  lon: number,
  categories: NearbyCategory[],
): NearbyHit[] {
  const nearest = new Map<string, NearbyHit>();

  for (const element of elements) {
    const tags = element.tags ?? {};
    const elLat = element.lat ?? element.center?.lat;
    const elLon = element.lon ?? element.center?.lon;
    if (typeof elLat !== "number" || typeof elLon !== "number") continue;

    for (const cat of categories) {
      const value = tags[cat.key];
      if (!value || !cat.values.includes(value)) continue;

      const distanceKm = km(lat, lon, elLat, elLon);
      const current = nearest.get(cat.id);
      if (current && current.distanceKm <= distanceKm) continue;
      nearest.set(cat.id, {
        categoryId: cat.id,
        label: cat.label,
        name: tags.name ?? null,
        distanceKm,
      });
    }
  }

  return [...nearest.values()].sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Ask for every chosen category at once. `run` supplies the transport (Overpass from
 * the browser, or our server route when that fails).
 */
export async function nearbyAmenities(
  lat: number,
  lon: number,
  radiusM: number,
  ids: string[],
  run: (query: string) => Promise<unknown>,
): Promise<NearbyHit[]> {
  const categories = NEARBY_CATEGORIES.filter((cat) => ids.includes(cat.id));
  if (!categories.length) return [];
  const reply = (await run(buildNearbyQuery(lat, lon, radiusM, categories))) as {
    elements?: Element[];
  };
  return parseNearby(reply?.elements ?? [], lat, lon, categories);
}

/**
 * Nominatim's category search for one value of one category, inside a bounded box.
 * The fallback when Overpass is unreachable: one request per value, and Nominatim asks
 * for at most one a second, so the caller paces them.
 */
export function nominatimNearbyUrl(
  cat: NearbyCategory,
  value: string,
  lat: number,
  lon: number,
  radiusM: number,
): string {
  const dLat = radiusM / 111320;
  const dLon = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  const viewbox = [lon - dLon, lat + dLat, lon + dLon, lat - dLat]
    .map((n) => n.toFixed(6))
    .join(",");
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", `[${cat.key}=${value}]`);
  url.searchParams.set("viewbox", viewbox);
  url.searchParams.set("bounded", "1");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "50");
  return url.toString();
}

export type NominatimRow = { lat?: string; lon?: string; name?: string };

/**
 * The same question through Nominatim. `fetchRows` is injected so the browser can send
 * the request (Nominatim is CORS-open) while the pacing stays here.
 *
 * Nominatim has no alternation, so a category with several values is asked one value at
 * a time, in the order they are listed — most likely first — and a category stops at
 * its first value that answers. A town search usually costs one request; it only walks
 * on when, say, `place=town` finds nothing and `place=city` has to be tried.
 */
export async function nearbyViaNominatim(
  lat: number,
  lon: number,
  radiusM: number,
  ids: string[],
  fetchRows: (url: string) => Promise<NominatimRow[]>,
): Promise<NearbyHit[]> {
  const categories = NEARBY_CATEGORIES.filter((cat) => ids.includes(cat.id));
  const nearest = new Map<string, NearbyHit>();
  let first = true;

  for (const cat of categories) {
    for (const value of cat.values) {
      if (!first) await sleep(1100); // Nominatim's policy: one request per second
      first = false;

      const rows = await fetchRows(nominatimNearbyUrl(cat, value, lat, lon, radiusM));
      if (!rows.length) continue;

      for (const row of rows) {
        const rLat = Number(row.lat);
        const rLon = Number(row.lon);
        if (!Number.isFinite(rLat) || !Number.isFinite(rLon)) continue;
        const distanceKm = km(lat, lon, rLat, rLon);
        const current = nearest.get(cat.id);
        if (current && current.distanceKm <= distanceKm) continue;
        nearest.set(cat.id, {
          categoryId: cat.id,
          label: cat.label,
          name: row.name ?? null,
          distanceKm,
        });
      }

      break; // this category is answered; the rest of its values are not worth asking
    }
  }

  return [...nearest.values()].sort((a, b) => a.distanceKm - b.distanceKm);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Great-circle distance, in km. */
function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
