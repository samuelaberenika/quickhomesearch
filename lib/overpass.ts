export const KINDS = [
  "hotel",
  "apartment",
  "hostel",
  "guest_house",
  "chalet",
] as const;

export type Kind = (typeof KINDS)[number];

/** How each kind is written for a reader. */
export const KIND_LABEL: Record<Kind, string> = {
  hotel: "Hotel",
  apartment: "Apartment",
  hostel: "Hostel",
  guest_house: "Guest house",
  chalet: "Chalet",
};

export type Property = {
  id: string;
  name: string;
  kind: Kind;
  lat: number;
  lon: number;
  stars?: number;
  website?: string;
  phone?: string;
  address?: string;
  rooms?: number;
  /** Every tag OSM holds for the place, so the page can show all of it. */
  tags: Record<string, string>;
  osmUrl: string;
};

type OsmElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

// overpass.osm.ch is excluded on purpose: it only holds Swiss data and answers 0 for the UK.
// Overpass blocks whole networks it judges abusive, so a browser can fail every mirror
// while our own server succeeds (and vice versa) — hence the server route at /api/places.
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://overpass-api.de/api/interpreter", // the main server is busy often; one retry
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

export function buildQuery(
  lat: number,
  lon: number,
  radiusM: number,
  types: string[] = ["accommodation"],
): string {
  return `[out:json][timeout:20];nwr${tourismFilter(types)}(around:${Math.round(radiusM)},${lat.toFixed(6)},${lon.toFixed(6)});out center tags 250;`;
}

/**
 * Types are alternatives, never conditions on the same element: asking for
 * ["tourism"="hotel"]["tourism"="apartment"] matches nothing at all.
 */
function tourismFilter(types: string[]): string {
  const map: Record<string, string> = {
    hotel: "hotel",
    apartment: "apartment",
    hostel: "hostel",
    guest_house: "guest_house",
    chalet: "chalet",
  };
  const wanted = types.map((t) => map[t]).filter(Boolean);
  if (!wanted.length) return '["tourism"]';
  if (wanted.length === 1) return `["tourism"="${wanted[0]}"]`;
  return `["tourism"~"^(${wanted.join("|")})$"]`;
}

/**
 * One Overpass query, mirrors tried in order, reply parsed. The area search has its
 * own richer version of this loop; this one is for callers that only need elements
 * back (the amenity lookup).
 */
export async function overpassJson(
  query: string,
  options: { maxAttempts?: number; timeoutMs?: number } = {},
): Promise<unknown> {
  const endpoints = options.maxAttempts ? ENDPOINTS.slice(0, options.maxAttempts) : ENDPOINTS;
  const timeoutMs = options.timeoutMs ?? 9000;
  let lastError = "no endpoint answered";

  for (const endpoint of endpoints) {
    const host = new URL(endpoint).host;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        lastError = `${host} returned ${res.status}`;
        continue;
      }
      const json = JSON.parse(await res.text()) as { elements?: unknown[] };
      if (!Array.isArray(json.elements)) {
        lastError = `${host} sent no elements`;
        continue;
      }
      return json;
    } catch (err) {
      lastError = `${host}: ${err instanceof Error ? err.message : "request failed"}`;
    }
  }

  throw new Error(`OpenStreetMap did not respond (${lastError}). Try again in a moment.`);
}

export async function searchArea(
  lat: number,
  lon: number,
  radiusM: number,
  types: string[] = ["accommodation"],
  onAttempt?: (attempt: number, host: string, total: number) => void,
  options: { maxAttempts?: number; timeoutMs?: number } = {},
): Promise<Property[]> {
  const query = buildQuery(lat, lon, radiusM, types);
  const endpoints = options.maxAttempts ? ENDPOINTS.slice(0, options.maxAttempts) : ENDPOINTS;
  const timeoutMs = options.timeoutMs ?? 9000;
  let lastError = "no endpoint answered";
  let emptyReply: OsmElement[] | undefined;

  for (const [index, endpoint] of endpoints.entries()) {
    const host = new URL(endpoint).host;
    onAttempt?.(index + 1, host, endpoints.length);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        // Short on purpose: when every mirror is at capacity the user should hear
        // back in seconds, not stare at a button for a minute.
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        lastError = `${host} returned ${res.status}`;
        continue;
      }
      const text = await res.text();
      let json: { elements?: OsmElement[] };
      try {
        json = JSON.parse(text);
      } catch {
        // Overpass reports its own faults as an HTML page with HTTP 200.
        lastError = `${host} refused the query`;
        continue;
      }
      if (!json.elements) {
        lastError = `${host} sent no elements`;
        continue;
      }
      // A mirror with partial data answers 0 where the planet mirror has results.
      if (!json.elements.length) {
        emptyReply ??= json.elements;
        continue;
      }
      return normalise(json.elements);
    } catch (err) {
      lastError = err instanceof Error ? `${host}: ${err.message}` : `failed on ${host}`;
    }
  }

  if (emptyReply) return normalise(emptyReply);
  throw new Error(`OpenStreetMap did not respond (${lastError}). Try again in a moment.`);
}

export function normalise(elements: OsmElement[]): Property[] {
  const out: Property[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = tags.name?.trim();
    const kind = tags.tourism as Kind | undefined;
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!name || !kind || !KINDS.includes(kind) || lat == null || lon == null) continue;

    out.push({
      id: `${el.type}/${el.id}`,
      name,
      kind,
      lat,
      lon,
      stars: parseFloat(tags.stars ?? "") || undefined,
      website: normaliseUrl(tags.website ?? tags["contact:website"]),
      phone: tags.phone ?? tags["contact:phone"],
      address: [tags["addr:housenumber"], tags["addr:street"], tags["addr:postcode"]]
        .filter(Boolean)
        .join(", ") || undefined,
      rooms: parseInt(tags.rooms ?? "", 10) || undefined,
      tags,
      osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    });
  }
  return dedupe(out);
}

function normaliseUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

// Duplicate OSM records (node + way for one building) would otherwise fill the list.
type Acc = { item: Property; score: number };

function dedupe(items: Property[]): Property[] {
  const merged: Acc[] = [];
  for (const item of items) {
    const twin = merged.find(
      (m) =>
        m.item.name.toLowerCase() === item.name.toLowerCase() &&
        Math.abs(m.item.lat - item.lat) < 0.002 &&
        Math.abs(m.item.lon - item.lon) < 0.003,
    );
    if (!twin) {
      merged.push({ item: { ...item }, score: score(item) });
      continue;
    }
    // One building is often a node plus a way: keep the richer record but fill its gaps.
    const richer = score(item) > twin.score ? item : twin.item;
    twin.item = { ...twin.item, ...stripEmpty(item), ...stripEmpty(richer) };
    twin.item.id = richer.id;
    twin.score = score(twin.item);
  }
  return merged.map((m) => m.item);
}

function score(p: Property): number {
  return [p.address, p.phone, p.website, p.stars, p.rooms].filter(Boolean).length;
}

function stripEmpty(item: Property): Partial<Property> {
  return Object.fromEntries(
    Object.entries(item).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  ) as Partial<Property>;
}
