"use client";

import { useState } from "react";
import { ArrowLeftRight, Info } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES, convert, currencyLabel, formatAmount } from "../lib/money";

/**
 * The price converter.
 *
 * Rates are the European Central Bank's daily reference rates; a few currencies the
 * ECB does not publish (the naira among them) come from a daily mid-market feed and
 * are named as such. Everything is a conversion from the site's sterling prices, and
 * the rate's own date is shown — an undated rate is not worth much.
 *
 * The disclosure is a shadcn Accordion and the two currency pickers are shadcn Selects,
 * so they are keyboard-operable and screen-reader-legible without this file saying so.
 */
export default function CurrencyConverter({
  rates,
  rateDate,
  ecbCodes,
  otherUpdated,
  activeCurrency,
  onUseCurrency,
}: {
  rates: Record<string, number>;
  rateDate: string | null;
  ecbCodes: string[];
  otherUpdated: string | null;
  activeCurrency: string;
  onUseCurrency: (code: string) => void;
}) {
  const [amount, setAmount] = useState(250);
  const [from, setFrom] = useState("GBP");
  const [to, setTo] = useState(activeCurrency === "GBP" ? "USD" : activeCurrency);

  const value = convert(amount, from, to, rates);
  const unit = convert(1, from, to, rates);
  const fromIsEcb = from === "GBP" || ecbCodes.includes(from);
  const toIsEcb = to === "GBP" || ecbCodes.includes(to);
  const bothEcb = fromIsEcb && toIsEcb;

  const picker = (id: string, label: string, value: string, onChange: (next: string) => void) => (
    <div className="field">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CURRENCIES.map((code) => (
            <SelectItem key={code} value={code}>
              {code} — {currencyLabel(code)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <Accordion type="single" collapsible className="converter">
      <AccordionItem value="converter">
        <AccordionTrigger>Price converter — see any amount in another currency</AccordionTrigger>

        <AccordionContent>
          <div className="converter-body">
            <div className="converter-row">
              <div className="field">
                <Label htmlFor="cc-amount">Amount</Label>
                <Input
                  id="cc-amount"
                  type="number"
                  min={0}
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  aria-label="Amount to convert"
                />
              </div>

              {picker("cc-from", "From", from, setFrom)}

              <Button
                type="button"
                className="btn-ghost converter-swap"
                aria-label="Swap the two currencies"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                }}
              >
                <ArrowLeftRight size={16} />
              </Button>

              {picker("cc-to", "To", to, setTo)}
            </div>

            <p className="converter-out" aria-live="polite">
              {value === null ? (
                <span className="field-hint">
                  No rate for {currencyLabel(to)} just now — nothing shown rather than a guess.
                </span>
              ) : (
                <>
                  <strong>{formatAmount(amount, from)}</strong>
                  <span aria-hidden> = </span>
                  <strong className="converter-value">{formatAmount(value, to)}</strong>
                  {unit !== null && (
                    <span className="field-hint">
                      1 {from} = {formatAmount(unit, to, 4)}
                    </span>
                  )}
                </>
              )}
            </p>

            <div className="converter-foot">
              <span className="field-hint">
                <Info size={12} aria-hidden />{" "}
                {bothEcb
                  ? `European Central Bank reference rates${rateDate ? `, ${rateDate}` : ""}.`
                  : `Mid-market rates${otherUpdated ? `, updated ${otherUpdated}` : ""}. The ECB does not publish ${currencyLabel(fromIsEcb ? to : from)}, so that leg is not an ECB figure.`}
              </span>
              <Button
                type="button"
                className="btn-ghost"
                onClick={() => onUseCurrency(to)}
                title={`Show every price on this page in ${currencyLabel(to)}`}
              >
                Show prices in {to}
              </Button>
            </div>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
