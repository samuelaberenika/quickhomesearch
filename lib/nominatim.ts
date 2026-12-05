/**
 * The fallback area search: Nominatim's category search.
 *
 * Overpass asks clients to be gentle, and when it is busy it rate-limits or blocks
 * whole networks — on a bad day every mirror fails for a browser *and* for our server.
 * Nominatim holds the same OpenStreetMap data and answers "[tourism=hotel]" inside a
 * bounded box, so the search still returns something.
 *
 * The trade-off: it comes back one category at a time and Nominatim asks for at most
 * one request per second, so a five-category search is five paced requests. It also
 * carries fewer tags than Overpass does (extratags help, but the full tag set only
 * comes from Overpass).
 */

import type { Kind, Property } from "./overpass";

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const KINDS: Kind[] = ["hotel", "apartment", "hostel", "guest_house", "chalet"];

type NominatimPlace = {
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  category?: string;
  type?: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string>;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A box around the radius, which is what Nominatim's `viewbox` wants. */
export function viewboxFor(lat: number, lon: number, radiusM: number): string {
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  return [lon - dLon, lat + dLat, lon + dLon, lat - dLat].map((n) => n.toFixed(6)).join(",");
}

export async function searchAreaNominatim(
  lat: number,
  lon: number,
  radiusM: number,
  types: string[] = KINDS,
): Promise<Property[]> {
  const wanted = KINDS.filter((k) => types.includes(k));
  const viewbox = viewboxFor(lat, lon, radiusM);
  const out: Property[] = [];
  const seen = new Set<string>();

  for (const [index, kind] of wanted.entries()) {
    // Nominatim's policy is one request per second; pace accordingly.
    if (index > 0) await sleep(1100);

    const url = new URL(NOMINATIM);
    url.searchParams.set("q", `[tourism=${kind}]`);
    url.searchParams.set("viewbox", viewbox);
    url.searchParams.set("bounded", "1");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("extratags", "1");
    url.searchParams.set("limit", "50");

    let rows: NominatimPlace[] = [];
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) continue;
      rows = (await res.json()) as NominatimPlace[];
    } catch {
      continue; // one category failing must not sink the rest
    }

    for (const row of rows) {
      const name = row.name?.trim();
      const latN = Number(row.lat);
      const lonN = Number(row.lon);
      if (!name || !Number.isFinite(latN) || !Number.isFinite(lonN)) continue;

      const key = `${name.toLowerCase()}|${latN.toFixed(4)}|${lonN.toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const a = row.address ?? {};
      const extra = row.extratags ?? {};
      out.push({
        id: `${row.osm_type ?? "x"}/${row.osm_id ?? key}`,
        name,
        kind,
        lat: latN,
        lon: lonN,
        stars: parseFloat(extra.stars ?? "") || undefined,
        website: normaliseUrl(extra.website),
        phone: extra.phone ?? extra["contact:phone"],
        rooms: parseInt(extra.rooms ?? "", 10) || undefined,
        address:
          [a.house_number, a.road, a.postcode].filter(Boolean).join(", ") ||
          row.display_name?.split(",").slice(1, 4).join(",").trim() ||
          undefined,
        tags: extra,
        osmUrl: `https://www.openstreetmap.org/${row.osm_type ?? "node"}/${row.osm_id ?? ""}`,
      });
    }
  }

  return out;
}

function normaliseUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}
