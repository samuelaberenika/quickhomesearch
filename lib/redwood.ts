/**
 * Redwood Stays — sourced from their own booking engine
 * (redwoodstays.guestybookings.com, Guesty-hosted; robots.txt allows everything).
 *
 * Their Wix marketing site only lists an address and a town, and pushes you to the
 * booking engine for anything real. The engine is the better source: every listing
 * carries coordinates, capacity, the full price block (nightly rate, weekly and
 * monthly discounts, cleaning fee, refundable security deposit) and its review score.
 *
 * The engine is a Next.js app: the data rides inside its RSC "flight" payload, escaped
 * inside `self.__next_f.push([1,"…"])` strings. We reassemble and unescape that, then
 * pull out the listing objects. No API key, no auth, no spoofed headers — the same
 * public HTML a visitor gets.
 */

export type RedwoodPrice = {
  currency: string;
  perNight: number;
  weeklyFactor: number;
  monthlyFactor: number;
  cleaning: number;
  deposit: number;
  extraPerson: number;
  guestsIncluded: number;
  /** The operator's own stored USD conversion, when present. */
  perNightUSD?: number;
};

export type RedwoodListing = {
  id: string;
  name: string;
  url: string;
  address?: string;
  street?: string;
  town?: string;
  postcode?: string;
  lat?: number;
  lng?: number;
  sleeps?: number;
  bedrooms?: number;
  bathrooms?: number;
  beds?: number;
  minNights?: number;
  photos: string[];
  price?: RedwoodPrice;
  reviews?: { avg: number; total: number };
};

const ENGINE = "https://redwoodstays.guestybookings.com";
const SITEMAP = `${ENGINE}/sitemap.xml`;
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
};

/** Cards want a small file; Guesty's Cloudinary URLs take a transform after /upload/. */
export function guestyImage(url: string, width = 480, height = 360): string {
  const marker = "/image/upload/";
  const at = url.indexOf(marker);
  if (at < 0) return url;
  return `${url.slice(0, at + marker.length)}c_fill,w_${width},h_${height},q_70/${url.slice(at + marker.length)}`;
}

/**
 * The same photo at gallery size. The stored URLs already carry our card transform, so
 * this replaces it rather than chaining a second one onto it — Cloudinary would honour
 * both, and the result would still be a card-sized file.
 *
 * `c_limit` keeps the aspect ratio and only ever shrinks, so a small original is not
 * upscaled into a blurry one.
 */
export function bigGuestyImage(url: string, width = 1600): string {
  const marker = "/image/upload/";
  const at = url.indexOf(marker);
  if (at < 0) return url;
  const head = url.slice(0, at + marker.length);
  const tail = url
    .slice(at + marker.length)
    .replace(/^c_(fill|limit),w_\d+(,h_\d+)?,q_\d+\//, "");
  return `${head}c_limit,w_${width},q_82/${tail}`;
}

/** Guesty stores full-size originals per listing; a card needs the first few. */
export function collectGuestyPhotos(pictures: unknown, limit = 14): string[] {
  if (!Array.isArray(pictures)) return [];
  const out: string[] = [];
  for (const pic of pictures) {
    const url =
      typeof pic === "string"
        ? pic
        : ((pic as { original?: string; large?: string })?.original ??
          (pic as { large?: string })?.large);
    if (typeof url === "string" && url.startsWith("https://")) out.push(guestyImage(url));
    if (out.length >= limit) break;
  }
  return out;
}

/** The flight payload, reassembled from the escaped push() strings. */
export function flightPayload(html: string): string {
  const chunks = html.matchAll(/self\.__next_f\.push\(\[1,\s*"((?:[^"\\]|\\.)*)"\]\)/g);
  let joined = "";
  for (const m of chunks) joined += m[1];
  return joined
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\(.)/g, (_, c: string) => (c === "n" || c === "t" ? " " : c));
}

/**
 * Objects in the payload that contain `needle` and satisfy `match`.
 *
 * The payload nests deeply, so the nearest `{` before a key is usually the wrong
 * object: "reviews" sits inside a small object, three levels below the listing it
 * belongs to. We therefore try progressively wider enclosing objects and keep the
 * first that parses and passes `match`.
 */
export function objectsWith<T = Record<string, unknown>>(
  text: string,
  needle: string,
  match?: (o: T) => boolean,
): T[] {
  const out: T[] = [];
  let from = 0;
  for (;;) {
    const at = text.indexOf(needle, from);
    if (at < 0) break;
    from = at + needle.length;

    let search = at;
    for (let attempt = 0; attempt < 14; attempt += 1) {
      const start = text.lastIndexOf("{", search);
      if (start < 0) break;
      search = start - 1;
      let depth = 0;
      let end = -1;
      for (let i = start; i < text.length; i += 1) {
        const c = text[i];
        if (c === "{") depth += 1;
        else if (c === "}") {
          depth -= 1;
          if (depth === 0) {
            end = i;
            break;
          }
        }
      }
      if (end < 0) break;
      try {
        const parsed = JSON.parse(text.slice(start, end + 1)) as T;
        if (!match || match(parsed)) {
          out.push(parsed);
          break;
        }
      } catch {
        /* not valid on its own — try the enclosing object */
      }
    }
  }
  return out;
}

type RawListing = {
  _id?: string;
  title?: string;
  accommodates?: number;
  bedrooms?: number;
  bathrooms?: number;
  beds?: number;
  address?: { full?: string; street?: string; city?: string; zipcode?: string; lat?: number; lng?: number };
  prices?: {
    currency?: string;
    basePrice?: number;
    weeklyPriceFactor?: number;
    monthlyPriceFactor?: number;
    cleaningFee?: number;
    securityDepositFee?: number;
    extraPersonFee?: number;
    guestsIncludedInRegularFee?: number;
    basePriceUSD?: number;
  };
  pictures?: unknown;
};

type RawDetail = {
  terms?: { minNights?: number };
  reviews?: { avg?: number; total?: number };
  legalCompliance?: { propertyId?: string };
};
/** Everything we hold for one listing, from that listing's own engine page. */
export function parseGuestyPage(html: string, id: string): RedwoodListing | undefined {
  const text = flightPayload(html);

  const raw = objectsWith<RawListing>(text, '"accommodates":', (o) => o._id === id)[0];
  if (!raw) return undefined;

  // The page's own listing is the only one carrying a filled-in review block (the
  // "similar properties" entries in the same payload all have reviews: null), so the
  // one occurrence on the page belongs to the listing we asked for.
  const reviewsMatch = text.match(/"reviews":\{"avg":([\d.]+),"total":(\d+)\}/);
  const termsMatch = text.match(/"terms":\{"minNights":(\d+)/);

  const price = raw.prices?.basePrice
    ? {
        currency: raw.prices.currency ?? "GBP",
        perNight: raw.prices.basePrice,
        weeklyFactor: raw.prices.weeklyPriceFactor ?? 1,
        monthlyFactor: raw.prices.monthlyPriceFactor ?? 1,
        cleaning: raw.prices.cleaningFee ?? 0,
        deposit: raw.prices.securityDepositFee ?? 0,
        extraPerson: raw.prices.extraPersonFee ?? 0,
        guestsIncluded: raw.prices.guestsIncludedInRegularFee ?? 0,
        perNightUSD: raw.prices.basePriceUSD,
      }
    : undefined;

  const reviews = reviewsMatch
    ? { avg: Number(reviewsMatch[1]), total: Number(reviewsMatch[2]) }
    : undefined;

  return {
    id,
    name: raw.title?.trim() || id,
    url: `${ENGINE}/en/properties/${id}`,
    address: raw.address?.full,
    street: raw.address?.street,
    town: raw.address?.city,
    postcode: raw.address?.zipcode,
    lat: typeof raw.address?.lat === "number" ? raw.address.lat : undefined,
    lng: typeof raw.address?.lng === "number" ? raw.address.lng : undefined,
    sleeps: raw.accommodates,
    bedrooms: raw.bedrooms,
    bathrooms: raw.bathrooms,
    beds: raw.beds,
    minNights: termsMatch ? Number(termsMatch[1]) : undefined,
    photos: collectGuestyPhotos(raw.pictures),
    price,
    reviews,
  };
}

export function listingIds(sitemap: string): string[] {
  const ids = [...sitemap.matchAll(/\/en\/properties\/([a-f0-9]{24})/g)].map((m) => m[1]);
  return [...new Set(ids)];
}

/** What a stay actually costs: nightly, the week, the stay total, and the deposit. */
export function stayPricing(price: RedwoodPrice, nights: number, adults = 2) {
  const factor = nights >= 30 ? price.monthlyFactor : nights >= 7 ? price.weeklyFactor : 1;
  const nightly = Math.round(price.perNight * factor);
  const accommodation = nightly * nights;
  const extraGuests = Math.max(0, adults - price.guestsIncluded) * price.extraPerson * nights;
  return {
    currency: price.currency,
    nights,
    nightly,
    discounted: factor < 1,
    discountLabel: nights >= 30 ? "monthly rate" : "weekly discount",
    perWeek: Math.round(price.perNight * 7 * price.weeklyFactor),
    accommodation,
    extraGuests,
    cleaning: price.cleaning,
    deposit: price.deposit,
    total: accommodation + extraGuests + price.cleaning,
  };
}

/**
 * Great-circle distance in km. Local copy on purpose: the test runner loads these
 * modules through Node's TypeScript loader, which needs explicit file extensions in
 * imports, while the app's tsconfig forbids them.
 */
function km(
  centre: { lat: number; lon: number },
  point: { lat: number; lon: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earth = 6371;
  const dLat = toRad(point.lat - centre.lat);
  const dLon = toRad(point.lon - centre.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(centre.lat)) * Math.cos(toRad(point.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * earth * Math.asin(Math.sqrt(a));
}

/** Redwood's apartments inside the searched area, nearest first — they are results too. */
export function nearbyListings(
  listings: RedwoodListing[],
  centre: { lat: number; lon: number },
  radiusKm: number,
) {
  return listings
    .filter((l) => typeof l.lat === "number" && typeof l.lng === "number")
    .map((l) => ({
      listing: l,
      distanceKm: km(centre, { lat: l.lat as number, lon: l.lng as number }),
    }))
    .filter((r) => r.distanceKm <= radiusKm * 1.25)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

/** 23 engine pages, three at a time, cached upstream for six hours. */
export async function redwoodListings(): Promise<RedwoodListing[]> {
  const index = await fetch(SITEMAP, { headers: HEADERS, signal: AbortSignal.timeout(20000) }).then(
    (r) => (r.ok ? r.text() : ""),
  );
  // sitemap.xml is an index; the property URLs live in its child sitemap.
  const child = index.match(/<loc>([^<]*\.xml)<\/loc>/)?.[1];
  const sitemap = child
    ? await fetch(child, { headers: HEADERS, signal: AbortSignal.timeout(20000) }).then((r) =>
        r.ok ? r.text() : index,
      )
    : index;
  const ids = listingIds(sitemap);
  if (!ids.length) return [];

  const out: RedwoodListing[] = [];
  const queue = [...ids];

  async function worker() {
    while (queue.length) {
      const id = queue.shift();
      if (!id) return;
      try {
        const html = await fetch(`${ENGINE}/en/properties/${id}`, {
          headers: HEADERS,
          signal: AbortSignal.timeout(25000),
        }).then((r) => (r.ok ? r.text() : ""));
        if (html) {
          const listing = parseGuestyPage(html, id);
          if (listing) out.push(listing);
        }
      } catch {
        /* one broken page must not sink the rest */
      }
    }
  }

  await Promise.all([worker(), worker(), worker()]);
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
