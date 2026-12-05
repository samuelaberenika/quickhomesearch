import { NextResponse } from "next/server";

export const revalidate = 43200; // 12 hours

type Rates = {
  at: number;
  date: string | null;
  rates: Record<string, number>;
  ecb: string[];
  otherUpdated: string | null;
};

// One table for the whole site. The ECB publishes once a working day, so 12 hours is
// generous; the fallback feed updates daily too.
let cache: Rates | null = null;
const TTL_MS = 12 * 60 * 60 * 1000;

/** The European Central Bank's daily reference rates, via frankfurter.dev. */
async function ecbRates(): Promise<{ date: string | null; rates: Record<string, number> }> {
  try {
    const res = await fetch("https://api.frankfurter.dev/v1/latest?base=GBP", {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return { date: null, rates: {} };
    const json = (await res.json()) as { date?: string; rates?: Record<string, number> };
    return { date: json.date ?? null, rates: json.rates ?? {} };
  } catch {
    return { date: null, rates: {} };
  }
}

/**
 * The ECB does not publish every currency people actually want — the Nigerian naira
 * is the obvious one for this site's owner. This daily mid-market feed fills the gaps
 * and is labelled separately, rather than those currencies silently vanishing.
 */
async function fallbackRates(): Promise<{ updated: string | null; rates: Record<string, number> }> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/GBP", {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return { updated: null, rates: {} };
    const json = (await res.json()) as {
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };
    if (json.rates?.GBP !== 1) return { updated: null, rates: {} };
    return { updated: json.time_last_update_utc ?? null, rates: json.rates ?? {} };
  } catch {
    return { updated: null, rates: {} };
  }
}

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return NextResponse.json({ ...cache, cached: true });
  }

  const [ecb, other] = await Promise.all([ecbRates(), fallbackRates()]);
  const rates: Record<string, number> = { ...other.rates, ...ecb.rates };
  delete rates.GBP;

  const payload: Rates = {
    at: Date.now(),
    date: ecb.date,
    rates,
    ecb: Object.keys(ecb.rates),
    otherUpdated: other.updated,
  };

  if (Object.keys(rates).length) cache = payload;
  return NextResponse.json(
    Object.keys(rates).length ? payload : { ...payload, note: "No rates available just now." },
  );
}
