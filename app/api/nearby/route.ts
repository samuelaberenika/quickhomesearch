import { NextResponse } from "next/server";
import { overpassJson } from "../../../lib/overpass";
import { NEARBY_CATEGORIES, buildNearbyQuery, parseNearby } from "../../../lib/nearby";

export const maxDuration = 30;

/**
 * The amenity lookup, from our own network.
 *
 * Same reason as /api/places: Overpass blocks whole networks, so when the browser
 * cannot reach a mirror this route tries them from a different one.
 */
export async function POST(request: Request) {
  let body: { lat?: number; lon?: number; radiusM?: number; ids?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ hits: [], note: "Bad request." }, { status: 400 });
  }

  const { lat, lon, radiusM, ids } = body;
  if (typeof lat !== "number" || typeof lon !== "number" || typeof radiusM !== "number") {
    return NextResponse.json({ hits: [], note: "lat, lon and radiusM are required." }, { status: 400 });
  }

  const categories = NEARBY_CATEGORIES.filter((cat) => (ids ?? []).includes(cat.id));
  if (!categories.length) return NextResponse.json({ hits: [] });

  try {
    const query = buildNearbyQuery(lat, lon, radiusM, categories);
    const reply = (await overpassJson(query)) as { elements?: never[] };
    return NextResponse.json({
      hits: parseNearby(reply?.elements ?? [], lat, lon, categories),
      via: "server",
    });
  } catch (err) {
    return NextResponse.json({
      hits: [],
      note: err instanceof Error ? err.message : "OpenStreetMap did not respond.",
    });
  }
}
