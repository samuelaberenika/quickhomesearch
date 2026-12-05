"use client";

import type { RedwoodListing, stayPricing } from "../lib/redwood";
import { formatMoney } from "../lib/money";
import { formatMiles } from "../lib/distance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Priced = ReturnType<typeof stayPricing>;

/**
 * A listing card.
 *
 * The reading order is the order the questions come in: what it is and who is selling
 * it, how it was rated, what the whole stay costs — the total first, everything after
 * it a qualifier — what is included, then the button.
 *
 * The small money facts are colour-coded, because they are not alike: a total is what
 * you pay, a deposit comes back to you, a cleaning fee is a fixed cost already inside
 * that total, and an extra is neither included nor refundable. The same colour means
 * the same thing on every card.
 */
export default function RedwoodCard({
  listing,
  distanceKm,
  index,
  stay,
  currency,
  rates,
  active,
  checkIn,
  checkOut,
  adults,
  onOpenGallery,
  onHover,
}: {
  listing: RedwoodListing;
  distanceKm: number;
  index: number;
  stay?: Priced;
  currency: string;
  rates: Record<string, number>;
  active: boolean;
  checkIn: string;
  checkOut: string;
  adults: number;
  onOpenGallery: (listing: RedwoodListing, index: number) => void;
  onHover: () => void;
}) {
  const money = (gbp: number) => formatMoney(gbp, currency, rates);
  const nights = stay?.nights ?? 1;
  // The dates travel with the link, so their engine opens ready to confirm them.
  const bookUrl = `${listing.url}?checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}`;

  return (
    <Card asChild className={`card card-rich${active ? " is-active" : ""}`}>
      <li data-row={`rw-${listing.id}`} onMouseEnter={onHover}>
      <div className="pin" aria-hidden="true">
        {index + 1}
      </div>

      <figure className="thumb">
        <Button
          type="button"
          className="thumb-open"
          onClick={() => onOpenGallery(listing, 0)}
          aria-label={`See all ${listing.photos.length} photos of ${listing.name}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={listing.photos[0]} alt={`Photo of ${listing.name}`} loading="lazy" />
          <Badge className="thumb-count">{listing.photos.length} photos</Badge>
        </Button>
      </figure>

      <div className="detail">
        <h3>{listing.name}</h3>

        <div className="listing-meta">
          <Badge className="provider-badge">Redwood Stays</Badge>
          <span className="reviews">
            <Badge className="rating">
              {listing.reviews ? `${listing.reviews.avg.toFixed(1)}/10` : "not rated"}
            </Badge>
            {listing.reviews && listing.reviews.total > 0
              ? `${listing.reviews.total} guest review${listing.reviews.total === 1 ? "" : "s"}`
              : ""}
          </span>
          <span className="where">
            {formatMiles(distanceKm)} from centre
            {listing.street ? ` · ${listing.street}${listing.town ? `, ${listing.town}` : ""}` : ""}
          </span>
        </div>

        {listing.price && stay ? (
          <div className="price-block">
            <div className="price-headline">
              <span className="price-total">{money(stay.total)}</span>
              <span className="price-total-label">
                estimated total for {nights} night{nights === 1 ? "" : "s"}
              </span>
            </div>

            <div className="price-sub">
              <span>{money(stay.nightly)} per night</span>
              <span aria-hidden>·</span>
              <span>1 week {money(stay.perWeek)}</span>
              {stay.discounted && stay.discountLabel ? (
                <Badge className="flag flag-good">{stay.discountLabel}</Badge>
              ) : null}
            </div>

            {/* This is arithmetic on their published rate, not a quote: whether those
                nights are free can only be answered by their engine. Say so here rather
                than letting someone plan around a number that may not be bookable. */}
            <p className="rate-note">
              From their published nightly rate — not a live quote. The button opens their engine
              on your dates to confirm it is free.
            </p>

            <div className="flags">
              {stay.deposit > 0 && (
                <Badge
                  className="flag flag-deposit"
                  title="Paid up front with the booking, and returned to you after the stay"
                >
                  {money(stay.deposit)} refundable deposit
                </Badge>
              )}
              {stay.cleaning > 0 && (
                <Badge
                  className="flag flag-fee"
                  title="A fixed cost that is already inside the total above"
                >
                  {money(stay.cleaning)} cleaning, included
                </Badge>
              )}
              {stay.extraGuests > 0 && (
                <Badge className="flag flag-extra" title="Charged on top, not inside the total">
                  {money(stay.extraGuests)} extra guests
                </Badge>
              )}
              {listing.minNights ? (
                <Badge className="flag flag-plain">minimum {listing.minNights} nights</Badge>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="field-hint">No price published for these dates — open the booking page.</p>
        )}

        <div className="room-details">
          <h4>What&rsquo;s included</h4>
          <ul>
            {listing.sleeps ? <li>Sleeps {listing.sleeps}</li> : null}
            {listing.bedrooms ? <li>{listing.bedrooms} bedroom{listing.bedrooms === 1 ? "" : "s"}</li> : null}
            {listing.bathrooms ? <li>{listing.bathrooms} bathroom{listing.bathrooms === 1 ? "" : "s"}</li> : null}
            <li>Self-catering — own kitchen and living space</li>
            {stay && stay.cleaning > 0 ? <li className="is-good">Cleaning included</li> : null}
            {stay && stay.deposit > 0 ? (
              <li className="is-refundable">Deposit refunded after the stay</li>
            ) : null}
          </ul>
        </div>

        <div className="links">
          <Button asChild className="btn-book">
            <a href={bookUrl} target="_blank" rel="noopener noreferrer">
              Check your dates &amp; book
            </a>
          </Button>
          <Button type="button" className="link-pill" onClick={() => onOpenGallery(listing, 0)}>
            See all {listing.photos.length} photos
          </Button>
        </div>
      </div>
      </li>
    </Card>
  );
}
