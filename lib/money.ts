/**
 * Prices and currencies.
 *
 * The site's own prices are in sterling, so every other currency is a conversion.
 * Rates come from the European Central Bank (via frankfurter.dev) and cover the
 * currencies the ECB publishes; a few common ones it does not publish — the Nigerian
 * naira among them — come from a daily mid-market feed and are marked as such in the
 * converter, rather than being quietly missing.
 */

export const CURRENCIES = [
  "GBP",
  "USD",
  "EUR",
  "AUD",
  "CAD",
  "CHF",
  "CNY",
  "CZK",
  "DKK",
  "HKD",
  "HUF",
  "ILS",
  "INR",
  "ISK",
  "JPY",
  "KRW",
  "MXN",
  "MYR",
  "NGN",
  "NOK",
  "NZD",
  "PHP",
  "PLN",
  "RON",
  "SEK",
  "SGD",
  "THB",
  "TRY",
  "ZAR",
  "AED",
  "BRL",
  "IDR",
] as const;

export type Currency = (typeof CURRENCIES)[number];

export const CURRENCY_NAMES: Record<string, string> = {
  GBP: "British pound",
  USD: "US dollar",
  EUR: "Euro",
  AUD: "Australian dollar",
  CAD: "Canadian dollar",
  CHF: "Swiss franc",
  CNY: "Chinese yuan",
  CZK: "Czech koruna",
  DKK: "Danish krone",
  HKD: "Hong Kong dollar",
  HUF: "Hungarian forint",
  ILS: "Israeli shekel",
  INR: "Indian rupee",
  ISK: "Icelandic króna",
  JPY: "Japanese yen",
  KRW: "South Korean won",
  MXN: "Mexican peso",
  MYR: "Malaysian ringgit",
  NGN: "Nigerian naira",
  NOK: "Norwegian krone",
  NZD: "New Zealand dollar",
  PHP: "Philippine peso",
  PLN: "Polish złoty",
  RON: "Romanian leu",
  SEK: "Swedish krona",
  SGD: "Singapore dollar",
  THB: "Thai baht",
  TRY: "Turkish lira",
  ZAR: "South African rand",
  AED: "UAE dirham",
  BRL: "Brazilian real",
  IDR: "Indonesian rupiah",
};

export function currencyLabel(code: string): string {
  return CURRENCY_NAMES[code] ?? code;
}

function gbpFormat(fractionDigits: number): Intl.NumberFormat {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: fractionDigits,
  });
}

/**
 * Show a GBP amount in the reader's currency. Without a rate we show sterling rather
 * than a number we cannot stand behind — a wrong price is worse than none.
 */
export function formatMoney(
  gbp: number,
  currency: string,
  rates: Record<string, number>,
  fractionDigits = 0,
): string {
  const rate = currency === "GBP" ? 1 : rates[currency];
  if (!rate) return gbpFormat(fractionDigits).format(gbp);
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: fractionDigits,
    }).format(gbp * rate);
  } catch {
    return gbpFormat(fractionDigits).format(gbp);
  }
}

/**
 * Convert between any two currencies using a GBP-based table: go through sterling, so
 * one table serves every pair.
 */
export function convert(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>,
): number | null {
  const perGbp = (code: string) => (code === "GBP" ? 1 : rates[code]);
  const fromRate = perGbp(from);
  const toRate = perGbp(to);
  if (!fromRate || !toRate) return null;
  return (amount / fromRate) * toRate;
}

/** A number in the reader's currency, for the converter's own output. */
export function formatAmount(
  value: number,
  currency: string,
  fractionDigits = 2,
): string {
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: fractionDigits,
    }).format(value);
  } catch {
    return `${value.toFixed(fractionDigits)} ${currency}`;
  }
}
