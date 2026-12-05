export type LinkQuery = {
  place: string;
  /**
   * The town behind the search, when we know it — a suggestion picked from the
   * list carries one. Providers whose search lives on a city page (HomeToGo,
   * Agoda, Homestay, Whimstay) need "Plymouth", not "Plymouth Hoe, PL1 2PA".
   */
  city?: string;
  checkIn: string;
  checkOut: string;
  adults: number;
};

/**
 * What each link does, as verified in a real browser (4–5 Dec 2026):
 *  - "dates": the site applied our check-in/out when opened — Airbnb, Vrbo,
 *             HomeToGo showed our arrival and departure.
 *  - "place": the site opened on a search for the place, but did not apply the
 *             arrival date (Booking, Expedia, cottages.com, Hoseasons, and the
 *             new Agoda, Plum Guide, Whimstay, Homestay) — confirm the dates there.
 *  - "none":  only a plain search page; the site strips query parameters
 *             (Sykes, holidaycottages.co.uk).
 */
export type Prefill = "dates" | "place" | "none";

export type Provider = {
  id: string;
  label: string;
  /** Trustpilot TrustScore out of 5, read on 5 Dec 2026. */
  trustpilot: number;
  /** Trustpilot's own profile: the number of reviews it is based on, and where to read them. */
  reviews: { count: number; url: string };
  prefill: Prefill;
  build: (q: LinkQuery) => string;
};

const enc = encodeURIComponent;

function nights(checkIn: string, checkOut: string): number {
  const ms = new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime();
  return Math.max(1, Math.round(ms / 864e5));
}

/** The town to hand a city-page provider: a picked city, else the part before the postcode. */
function town(q: LinkQuery): string {
  return (q.city?.trim() || q.place.split(",")[0] || q.place).trim();
}

/** Lower-case, dash-joined slug — what HomeToGo, Agoda and Homestay put in their URLs. */
function townSlug(q: LinkQuery): string {
  return town(q).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Capitalised, dash-joined slug — Whimstay writes its city URLs that way ("Park-City"). */
function townTitle(q: LinkQuery): string {
  return town(q)
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join("-");
}

export const PROVIDERS: Provider[] = [
  {
    id: "airbnb",
    label: "Airbnb",
    trustpilot: 1.2,
    reviews: { count: 1689, url: "https://uk.trustpilot.com/review/www.airbnb.co.uk" },
    prefill: "dates",
    build: (q) =>
      `https://www.airbnb.co.uk/s/${enc(q.place)}/homes` +
      `?checkin=${q.checkIn}&checkout=${q.checkOut}&adults=${q.adults}`,
  },
  {
    id: "vrbo",
    label: "Vrbo",
    trustpilot: 4.2,
    reviews: { count: 140389, url: "https://uk.trustpilot.com/review/www.vrbo.com" },
    prefill: "dates",
    build: (q) =>
      `https://www.vrbo.com/en-gb/search?destination=${enc(q.place)}` +
      `&startDate=${q.checkIn}&endDate=${q.checkOut}&adults=${q.adults}`,
  },
  {
    id: "booking",
    label: "Booking.com",
    trustpilot: 1.5,
    reviews: { count: 132081, url: "https://uk.trustpilot.com/review/www.booking.com" },
    prefill: "place",
    build: (q) =>
      `https://www.booking.com/searchresults.html?ss=${enc(q.place)}` +
      `&checkin=${q.checkIn}&checkout=${q.checkOut}&group_adults=${q.adults}` +
      `&no_rooms=1&group_children=0&selected_currency=GBP`,
  },
  {
    id: "expedia",
    label: "Expedia",
    trustpilot: 3.9,
    reviews: { count: 9711, url: "https://uk.trustpilot.com/review/www.expedia.co.uk" },
    prefill: "place",
    build: (q) =>
      `https://www.expedia.co.uk/Hotel-Search?destination=${enc(q.place)}` +
      `&startDate=${q.checkIn}&endDate=${q.checkOut}&adults=${q.adults}`,
  },
  {
    id: "hometogo",
    label: "HomeToGo",
    trustpilot: 4.7,
    reviews: { count: 1108, url: "https://uk.trustpilot.com/review/www.hometogo.co.uk" },
    prefill: "dates",
    build: (q) =>
      `https://www.hometogo.co.uk/f/${townSlug(q)}/` +
      `?arrival=${q.checkIn}&duration=${nights(q.checkIn, q.checkOut)}&adults=${q.adults}`,
  },
  {
    id: "plumguide",
    label: "Plum Guide",
    trustpilot: 4.5,
    reviews: { count: 4221, url: "https://uk.trustpilot.com/review/plumguide.com" },
    prefill: "place",
    build: (q) => `https://www.plumguide.com/search?location=${enc(q.place)}`,
  },
  {
    id: "agoda",
    label: "Agoda Homes",
    trustpilot: 3.6,
    reviews: { count: 64209, url: "https://uk.trustpilot.com/review/www.agoda.com" },
    prefill: "place",
    build: (q) => `https://www.agoda.com/en-gb/city/${townSlug(q)}-gb.html`,
  },
  {
    id: "whimstay",
    label: "Whimstay",
    trustpilot: 4.5,
    reviews: { count: 594, url: "https://uk.trustpilot.com/review/whimstay.com" },
    prefill: "place",
    build: (q) =>
      `https://www.whimstay.com/vacation-rentals/${townTitle(q)}` +
      `?check_in=${q.checkIn}&check_out=${q.checkOut}`,
  },
  {
    id: "homestay",
    label: "Homestay.com",
    trustpilot: 2.1,
    reviews: { count: 5905, url: "https://uk.trustpilot.com/review/homestay.com" },
    prefill: "place",
    build: (q) => `https://www.homestay.com/united-kingdom/${townSlug(q)}`,
  },
  {
    id: "cottages",
    label: "cottages.com",
    trustpilot: 4.6,
    reviews: { count: 108411, url: "https://uk.trustpilot.com/review/cottages.com" },
    prefill: "place",
    build: (q) =>
      `https://www.cottages.com/search?location=${enc(q.place)}` +
      `&arrival=${q.checkIn}&nights=${nights(q.checkIn, q.checkOut)}&partySize=${q.adults}`,
  },
  {
    id: "hoseasons",
    label: "Hoseasons",
    trustpilot: 4.5,
    reviews: { count: 65206, url: "https://uk.trustpilot.com/review/www.hoseasons.co.uk" },
    prefill: "place",
    build: (q) =>
      `https://www.hoseasons.co.uk/search?searchTerm=${enc(q.place)}` +
      `&arrivalDate=${q.checkIn}&nights=${nights(q.checkIn, q.checkOut)}&adults=${q.adults}`,
  },
  {
    id: "sykes",
    label: "Sykes Cottages",
    trustpilot: 4.3,
    reviews: { count: 192780, url: "https://uk.trustpilot.com/review/www.sykescottages.co.uk" },
    prefill: "none",
    build: (q) => `https://www.sykescottages.co.uk/search.html?q=${enc(q.place)}`,
  },
  {
    id: "holidaycottages",
    label: "holidaycottages.co.uk",
    trustpilot: 4.6,
    reviews: { count: 136761, url: "https://uk.trustpilot.com/review/www.holidaycottages.co.uk" },
    prefill: "none",
    build: (q) => `https://www.holidaycottages.co.uk/cottages?searchTerm=${enc(q.place)}`,
  },
];

export function providerById(id: string): Provider | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

/** Last resort for an unknown provider id. */
export function fallbackSearch(id: string, place: string): string {
  return providerById(id)?.build({
    place,
    checkIn: isoInDays(21),
    checkOut: isoInDays(24),
    adults: 2,
  }) ?? `https://duckduckgo.com/?q=${enc(place)}+accommodation`;
}

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
