import { NextResponse } from "next/server";
import { priceSource, type PriceResult } from "../../../lib/prices";

// Prices are the only thing worth caching server-side: they cost credits.
const cache = new Map<string, { at: number; result: PriceResult }>();
const TTL_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    place?: string;
    checkIn?: string;
    checkOut?: string;
    adults?: number;
  } | null;

  if (!body?.place || !body.checkIn || !body.checkOut) {
    return NextResponse.json({ error: "place, checkIn and checkOut are required" }, { status: 400 });
  }

  const adults = Math.min(10, Math.max(1, Number(body.adults) || 2));
  const key = `${body.place}|${body.checkIn}|${body.checkOut}|${adults}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return NextResponse.json({ ...hit.result, cached: true });
  }

  try {
    const result = await priceSource().search({
      place: body.place,
      checkIn: body.checkIn,
      checkOut: body.checkOut,
      adults,
    });
    if (result.properties.length) cache.set(key, { at: Date.now(), result });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({
      provider: "error",
      currency: "GBP",
      properties: [],
      note: err instanceof Error ? err.message : "Price lookup failed.",
    });
  }
}
