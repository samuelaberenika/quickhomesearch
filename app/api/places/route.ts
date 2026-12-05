import { NextResponse } from "next/server";
import { searchArea } from "../../../lib/overpass";

export const maxDuration = 60;

/**
 * Overpass from our own server.
 *
 * Overpass asks clients to be light, and it blocks whole networks that it thinks
 * are abusive — a visitor's browser (or a corporate VPN) can be on one. Vercel's
 * egress is a different network, so when the browser cannot reach any mirror this
 * route tries them again from here.
 */
export async function POST(request: Request) {
  let body: { lat?: number; lon?: number; radiusM?: number; types?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ properties: [], note: "Bad request." }, { status: 400 });
  }

  const { lat, lon, radiusM, types } = body;
  if (typeof lat !== "number" || typeof lon !== "number" || typeof radiusM !== "number") {
    return NextResponse.json({ properties: [], note: "lat, lon and radiusM are required." }, { status: 400 });
  }

  try {
    const properties = await searchArea(lat, lon, radiusM, types ?? []);
    return NextResponse.json({ properties, via: "server" });
  } catch (err) {
    return NextResponse.json({
      properties: [],
      note: err instanceof Error ? err.message : "OpenStreetMap did not respond.",
    });
  }
}
