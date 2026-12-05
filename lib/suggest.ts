export type Suggestion = {
  id: string;
  short: string;
  detail: string;
  lat: number;
  lon: number;
  /** The town, when Photon gives one — city-page providers search on this. */
  city?: string;
};

/** west,south,east,north — keeps suggestions inside the UK, which is the scope. */
const UK_BBOX = "-8.65,49.86,1.77,60.86";

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
    osm_value?: string;
  };
};

/**
 * Photon (komoot) rather than Nominatim: it does prefix matching, so "Plym"
 * suggests the town instead of nothing. Nominatim is a geocoder, and for partial
 * words it ranks badly — a half-typed town name resolved to a house in another county.
 * Nominatim is still used for the coordinate lookup of free-typed text (geocode.ts).
 */
export async function suggest(query: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "6");
  url.searchParams.set("lang", "en");
  url.searchParams.set("bbox", UK_BBOX);

  const res = await fetch(url, { headers: { Accept: "application/json" }, signal });
  if (!res.ok) return [];
  const json = (await res.json()) as { features?: PhotonFeature[] };
  return toSuggestions(json.features ?? []);
}

export function toSuggestions(features: PhotonFeature[]): Suggestion[] {
  const seen = new Set<string>();
  const out: Suggestion[] = [];

  for (const feature of features) {
    const p = feature.properties ?? {};
    const coords = feature.geometry?.coordinates;
    const short = p.name?.trim();
    if (!short || !coords) continue;
    const [lon, lat] = coords;
    if (typeof lat !== "number" || typeof lon !== "number") continue;
    // The bbox already limits this; the check catches anything that slips through.
    if (p.countrycode && p.countrycode.toUpperCase() !== "GB") continue;

    const street = p.street
      ? [p.housenumber, p.street].filter(Boolean).join(" ")
      : undefined;
    const detail = [
      street,
      p.city,
      p.county && p.county !== p.city ? p.county : undefined,
      p.postcode,
      p.country,
    ]
      .filter(Boolean)
      .join(", ");

    const key = `${short.toLowerCase()}|${lat.toFixed(3)}|${lon.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    out.push({
      id: `${p.osm_type ?? "x"}${p.osm_id ?? key}`,
      short,
      detail,
      lat,
      lon,
      city: p.city?.trim() || undefined,
    });
  }
  return out;
}
