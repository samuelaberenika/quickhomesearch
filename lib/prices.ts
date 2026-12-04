export type PriceOffer = {
  source: string;
  perNight?: number;
  total?: number;
  freeCancellation?: boolean;
  link: string;
};

export type PricedProperty = {
  name: string;
  lat?: number;
  lon?: number;
  rating?: number;
  reviews?: number;
  hotelClass?: number;
  offers: PriceOffer[];
  bestTotal?: number;
};

export type PriceResult = {
  provider: string;
  currency: string;
  properties: PricedProperty[];
  note?: string;
};

export type PriceQuery = {
  place: string;
  checkIn: string;
  checkOut: string;
  adults: number;
};

export interface PriceSource {
  name: string;
  search(q: PriceQuery): Promise<PriceResult>;
}

/** No key configured: the app still works, prices are simply absent. */
const none: PriceSource = {
  name: "none",
  async search() {
    return {
      provider: "none",
      currency: "GBP",
      properties: [],
      note: "No price provider configured — use the site links to see live prices.",
    };
  },
};

type Num = { extracted_price?: number } | undefined;

type ApiProperty = {
  name?: string;
  gps_coordinates?: { latitude?: number; longitude?: number };
  rating?: number;
  reviews?: number;
  extracted_hotel_class?: number;
  total_price?: Num;
  price_per_night?: Num;
  offers?: Array<{
    source?: string;
    link?: string;
    total_price?: Num;
    price_per_night?: Num;
    has_free_cancellation?: boolean;
  }>;
};

/**
 * SearchApi (searchapi.io) google_hotels engine. 100 free requests, no card.
 * Schema read from https://www.searchapi.io/docs/google-hotels-api on 2026-12-04.
 */
function searchApi(apiKey: string): PriceSource {
  return {
    name: "searchapi",
    async search(q) {
      const url = new URL("https://www.searchapi.io/api/v1/search");
      url.searchParams.set("engine", "google_hotels");
      url.searchParams.set("q", q.place);
      url.searchParams.set("check_in_date", q.checkIn);
      url.searchParams.set("check_out_date", q.checkOut);
      url.searchParams.set("adults", String(q.adults));
      url.searchParams.set("currency", "GBP");
      url.searchParams.set("gl", "uk");
      url.searchParams.set("hl", "en");
      url.searchParams.set("api_key", apiKey);

      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) {
        const body = await res.text();
        return {
          provider: "searchapi",
          currency: "GBP",
          properties: [],
          note:
            res.status === 401 || res.status === 403
              ? "Price provider rejected the key."
              : res.status === 429
                ? "Free price credits are used up for now."
                : `Price lookup failed (${res.status}${body ? `: ${body.slice(0, 90)}` : ""}).`,
        };
      }

      const json = (await res.json()) as { properties?: ApiProperty[]; error?: string };
      if (json.error) {
        return { provider: "searchapi", currency: "GBP", properties: [], note: json.error };
      }

      const properties = (json.properties ?? [])
        .filter((p) => p.name)
        .map((p) => {
          const offers = (p.offers ?? [])
            .filter((o) => o.source && o.link)
            .map((o) => ({
              source: o.source as string,
              link: o.link as string,
              perNight: o.price_per_night?.extracted_price,
              total: o.total_price?.extracted_price,
              freeCancellation: o.has_free_cancellation,
            }));
          const totals = offers.map((o) => o.total).filter((n): n is number => !!n);
          return {
            name: p.name as string,
            lat: p.gps_coordinates?.latitude,
            lon: p.gps_coordinates?.longitude,
            rating: p.rating,
            reviews: p.reviews,
            hotelClass: p.extracted_hotel_class,
            offers,
            bestTotal: totals.length ? Math.min(...totals) : p.total_price?.extracted_price,
          };
        })
        .filter((p) => p.offers.length || p.bestTotal);

      return { provider: "searchapi", currency: "GBP", properties };
    },
  };
}

export function priceSource(): PriceSource {
  const key = process.env.SEARCHAPI_KEY;
  if (key) return searchApi(key);
  return none;
}
