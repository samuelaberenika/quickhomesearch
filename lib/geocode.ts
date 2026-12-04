export type Place = {
  lat: number;
  lon: number;
  label: string;
  short: string;
};

const cache = new Map<string, Place>();

/** Nominatim: 1 request/second, needs an identifying Referer — the browser sends it. */
export async function geocode(destination: string): Promise<Place> {
  const key = destination.trim().toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", destination);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "gb");
  url.searchParams.set("addressdetails", "1");

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Place lookup failed (${res.status}).`);

  const rows = (await res.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
    name?: string;
  }>;
  if (!rows.length) {
    throw new Error(`Could not find "${destination}" in the UK. Try a town or postcode.`);
  }

  const row = rows[0];
  const place: Place = {
    lat: parseFloat(row.lat),
    lon: parseFloat(row.lon),
    label: row.display_name,
    short: row.name || row.display_name.split(",")[0],
  };
  cache.set(key, place);
  return place;
}
