export const CURRENCIES = [
  "GBP",
  "USD",
  "EUR",
  "AUD",
  "CAD",
  "INR",
  "NGN",
  "ZAR",
  "JPY",
  "CHF",
  "AED",
] as const;

export type Currency = (typeof CURRENCIES)[number];

const GBP = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

/**
 * Show a GBP amount in the reader's currency. Without a rate we show sterling
 * rather than a number we cannot stand behind — a wrong price is worse than none.
 */
export function formatMoney(gbp: number, currency: string, rates: Record<string, number>): string {
  const rate = currency === "GBP" ? 1 : rates[currency];
  if (!rate) return GBP.format(gbp);
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(gbp * rate);
  } catch {
    return GBP.format(gbp);
  }
}
