import { NextResponse } from "next/server";
import { redwoodListings, type RedwoodListing } from "../../../lib/redwood";

// Fetching ~45 engine pages on a cold cache takes about 8s; give it headroom.
export const maxDuration = 60;

// ~45 engine pages is a lot of fetching; keep the result for six hours.
let cache: { at: number; listings: RedwoodListing[]; rates: Record<string, number> } | null = null;
const TTL_MS = 6 * 60 * 60 * 1000;

const CURRENCIES = ["USD", "EUR", "AUD", "CAD", "INR", "NGN", "ZAR", "JPY", "CHF", "AED"];

/** One day's ECB rates, so a price can be shown in the currency you think in. */
async function gbpRates(): Promise<Record<string, number>> {
  try {
    const res = await fetch(
      `https://api.frankfurter.dev/v1/latest?base=GBP&symbols=${CURRENCIES.join(",")}`,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!res.ok) return {};
    const json = (await res.json()) as { rates?: Record<string, number> };
    return json.rates ?? {};
  } catch {
    return {};
  }
}

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return NextResponse.json({ ...cache, cached: true });
  }
  try {
    const [listings, rates] = await Promise.all([redwoodListings(), gbpRates()]);
    if (listings.length) cache = { at: Date.now(), listings, rates };
    return NextResponse.json({
      listings,
      rates,
      at: cache?.at,
      note: listings.length ? undefined : "Redwood Stays returned no listings just now.",
    });
  } catch (err) {
    return NextResponse.json({
      listings: cache?.listings ?? [],
      rates: cache?.rates ?? {},
      at: cache?.at,
      note: err instanceof Error ? err.message : "Redwood Stays could not be reached.",
    });
  }
}
