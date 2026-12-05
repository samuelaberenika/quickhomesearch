export type Photo = {
  /** Direct image URL, safe to hotlink (Wikimedia and Wix CDNs both allow it). */
  url: string;
  /** The file's page, so the credit can link somewhere real. */
  pageUrl: string;
  author: string;
  licence: string;
  source: "Wikimedia Commons" | "Redwood Stays";
};

type ImageInfo = {
  thumburl?: string;
  url?: string;
  descriptionurl?: string;
  extmetadata?: Record<string, { value?: string }>;
};

function stripHtml(value?: string): string {
  if (!value) return "unknown";
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || "unknown";
}

/** filename only, in the form the Commons API expects */
export function fileName(value?: string): string | undefined {
  if (!value) return undefined;
  return value.replace(/^File:/i, "").trim().replace(/ /g, "_");
}

/**
 * Photo details for up to 50 files in one request: thumbnail, licence and author.
 * Both of those are licence obligations, not decoration — CC BY-SA requires them.
 */
export async function imageDetails(
  files: string[],
  signal?: AbortSignal,
): Promise<Map<string, Photo>> {
  const out = new Map<string, Photo>();
  const wanted = [...new Set(files.filter(Boolean))].slice(0, 50);
  if (!wanted.length) return out;

  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("titles", wanted.map((f) => `File:${f}`).join("|"));
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|extmetadata");
  url.searchParams.set("iiurlwidth", "900");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const res = await fetch(url, { signal });
  if (!res.ok) return out;
  const json = (await res.json()) as {
    query?: { pages?: Record<string, { title?: string; imageinfo?: ImageInfo[] }> };
  };

  for (const page of Object.values(json.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    const title = fileName(page.title);
    if (!info || !title) continue;
    const thumb = (info.thumburl ?? info.url ?? "").split("?")[0];
    if (!thumb) continue;
    out.set(title, {
      url: thumb.replace("thumb.wikimedia.org", "upload.wikimedia.org"),
      pageUrl: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${title}`,
      author: stripHtml(info.extmetadata?.Artist?.value),
      licence: stripHtml(info.extmetadata?.LicenseShortName?.value),
      source: "Wikimedia Commons",
    });
  }
  return out;
}

type GeoResult = { title?: string };

function normaliseWords(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.(jpe?g|png|webp|gif)$/i, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The whole property name must appear in the file name.
 *
 * Matching on any shared long word is not enough: a shared town name alone attached
 * a photo of a city bus ("Bristol Citybus 433") to a hotel in that town, and "Grand
 * Hotel apartments" to the Grosvenor Hotel. A wrong photo is worse than none.
 */
export function fileMatchesProperty(file: string, propertyName: string): boolean {
  const target = normaliseWords(propertyName);
  if (target.length < 5) return false;
  return normaliseWords(file).includes(target);
}

/**
 * Commons by proximity alone returns the street, not the building ("Oil Tank and
 * storage facilities" for a hotel 150 m away). So a nearby file is only accepted
 * when its filename actually names the property.
 */
export async function nearbyPhotos(
  property: { name: string; lat: number; lon: number },
  signal?: AbortSignal,
): Promise<Photo[]> {
  if (normaliseWords(property.name).length < 5) return [];

  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "geosearch");
  url.searchParams.set("gscoord", `${property.lat}|${property.lon}`);
  url.searchParams.set("gsradius", "150");
  url.searchParams.set("gslimit", "20");
  url.searchParams.set("gsnamespace", "6");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const json = (await res.json()) as { query?: { geosearch?: GeoResult[] } };

  const matches = (json.query?.geosearch ?? [])
    .map((r) => r.title ?? "")
    .map((t) => fileName(t) ?? "")
    .filter((file) => fileMatchesProperty(file, property.name))
    .slice(0, 4);

  if (!matches.length) return [];
  const details = await imageDetails(matches, signal);
  return matches.map((f) => details.get(f)).filter((p): p is Photo => Boolean(p));
}
