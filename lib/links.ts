export type LinkQuery = {
  place: string;
  checkIn: string;
  checkOut: string;
  adults: number;
};

/**
 * What each link does, as verified in a real browser on 2026-12-04:
 *  - "dates": the site applied our check-in/out when opened (Airbnb showed "25–28 Dec").
 *  - "place": the site opened on a search for the place and parsed our other
 *             parameters, but did not apply the arrival date (Booking, cottages.com,
 *             Hoseasons, Expedia — Expedia's parameters are documented but its pages
 *             block datacentre IPs, so it could not be confirmed from this host).
 *  - "none":  only a plain search page; these two sites strip query parameters
 *             (Sykes, holidaycottages.co.uk).
 */
export type Prefill = "dates" | "place" | "none";

export type Provider = {
  id: string;
  label: string;
  trustpilot: number;
  prefill: Prefill;
  build: (q: LinkQuery) => string;
};

const enc = encodeURIComponent;

function nights(checkIn: string, checkOut: string): number {
  const ms = new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime();
  return Math.max(1, Math.round(ms / 864e5));
}

export const PROVIDERS: Provider[] = [
  {
    id: "airbnb",
    label: "Airbnb",
    trustpilot: 1.2,
    prefill: "dates",
    build: (q) =>
      `https://www.airbnb.co.uk/s/${enc(q.place)}/homes` +
      `?checkin=${q.checkIn}&checkout=${q.checkOut}&adults=${q.adults}`,
  },
  {
    id: "expedia",
    label: "Expedia",
    trustpilot: 3.9,
    prefill: "place",
    build: (q) =>
      `https://www.expedia.co.uk/Hotel-Search?destination=${enc(q.place)}` +
      `&startDate=${q.checkIn}&endDate=${q.checkOut}&adults=${q.adults}`,
  },
  {
    id: "booking",
    label: "Booking.com",
    trustpilot: 1.4,
    prefill: "place",
    build: (q) =>
      `https://www.booking.com/searchresults.html?ss=${enc(q.place)}` +
      `&checkin=${q.checkIn}&checkout=${q.checkOut}&group_adults=${q.adults}` +
      `&no_rooms=1&group_children=0&selected_currency=GBP`,
  },
  {
    id: "cottages",
    label: "cottages.com",
    trustpilot: 4.6,
    prefill: "place",
    build: (q) =>
      `https://www.cottages.com/search?location=${enc(q.place)}` +
      `&arrival=${q.checkIn}&nights=${nights(q.checkIn, q.checkOut)}&partySize=${q.adults}`,
  },
  {
    id: "hoseasons",
    label: "Hoseasons",
    trustpilot: 4.5,
    prefill: "place",
    build: (q) =>
      `https://www.hoseasons.co.uk/search?searchTerm=${enc(q.place)}` +
      `&arrivalDate=${q.checkIn}&nights=${nights(q.checkIn, q.checkOut)}&adults=${q.adults}`,
  },
  {
    id: "sykes",
    label: "Sykes Cottages",
    trustpilot: 4.3,
    prefill: "none",
    build: (q) => `https://www.sykescottages.co.uk/search.html?q=${enc(q.place)}`,
  },
  {
    id: "holidaycottages",
    label: "holidaycottages.co.uk",
    trustpilot: 4.6,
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
