import { NextResponse } from "next/server";
import { redwoodListings, type RedwoodListing } from "../../../lib/redwood";

// 23 pages is a lot of fetching; keep the result for six hours.
let cache: { at: number; listings: RedwoodListing[] } | null = null;
const TTL_MS = 6 * 60 * 60 * 1000;

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return NextResponse.json({ listings: cache.listings, cached: true });
  }
  try {
    const listings = await redwoodListings();
    if (listings.length) cache = { at: Date.now(), listings };
    return NextResponse.json({
      listings,
      note: listings.length
        ? undefined
        : "Redwood Stays returned no listings just now.",
    });
  } catch (err) {
    return NextResponse.json({
      listings: cache?.listings ?? [],
      note: err instanceof Error ? err.message : "Redwood Stays could not be reached.",
    });
  }
}
