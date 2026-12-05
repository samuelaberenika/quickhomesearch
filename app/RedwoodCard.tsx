"use client";

import type { RedwoodListing, stayPricing } from "../lib/redwood";
import { formatMoney } from "../lib/money";
import { formatMiles } from "../lib/distance";

type Priced = ReturnType<typeof stayPricing>;

/**
 * A Redwood Stays apartment, as a result card: its own photos (openable in place),
 * its review score, and what a stay actually costs — nightly, the week, the stay
 * total and the refundable deposit — in whichever currency is selected.
 */
export default function RedwoodCard({
  listing,
  distanceKm,
  index,
  stay,
  currency,
  rates,
  active,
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
  onOpenGallery: (listing: RedwoodListing, index: number) => void;
  onHover: () => void;
}) {
  const money = (gbp: number) => formatMoney(gbp, currency, rates);

  return (
    <li
      data-row={`rw-${listing.id}`}
      className={`card${active ? " is-active" : ""}`}
      onMouseEnter={onHover}
    >
      <div className="pin" aria-hidden="true">
        {index + 1}
      </div>
      <figure className="thumb">
        <button
          type="button"
          className="thumb-open"
          onClick={() => onOpenGallery(listing, 0)}
          aria-label={`See all ${listing.photos.length} photos of ${listing.name}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={listing.photos[0]} alt={`Photo of ${listing.name}`} loading="lazy" />
        </button>
        <figcaption>
          <button type="button" className="linklike" onClick={() => onOpenGallery(listing, 0)}>
            {listing.photos.length} photos
          </button>{" "}
          · redwoodstays.com
        </figcaption>
      </figure>

      <div>
        <h3>{listing.name}</h3>

        <div className="meta">
          <span className="tag">Redwood Stays</span>
          <span>{formatMiles(distanceKm)} from centre</span>
          {listing.street && (
            <span>
              · {listing.street}
              {listing.town ? `, ${listing.town}` : ""}
            </span>
          )}
          {listing.sleeps ? <span>· sleeps {listing.sleeps}</span> : null}
          {listing.bedrooms ? <span>· {listing.bedrooms} bed</span> : null}
          {listing.bathrooms ? <span>· {listing.bathrooms} bath</span> : null}
        </div>

        {listing.reviews && listing.reviews.total > 0 && (
          <div className="review-line">
            <span className="rating">{listing.reviews.avg.toFixed(1)}/10</span>
            <span>
              {listing.reviews.total} guest review{listing.reviews.total === 1 ? "" : "s"}
            </span>
          </div>
        )}

        {listing.price && stay && (
          <div className="price-block">
            <div className="price-line">
              <span className="price">{money(stay.nightly)}</span>
              <span className="per">per night</span>
            </div>
            <div className="meta">
              <span>1 week {money(stay.perWeek)}</span>
              <span>
                · {stay.nights} night{stay.nights === 1 ? "" : "s"} {money(stay.total)}
              </span>
              {stay.deposit > 0 && <span>· {money(stay.deposit)} refundable deposit</span>}
              {stay.cleaning > 0 && <span>· incl. {money(stay.cleaning)} cleaning</span>}
              {stay.extraGuests > 0 && <span>· {money(stay.extraGuests)} extra guests</span>}
              {stay.discounted && <span>· {stay.discountLabel}</span>}
            </div>
          </div>
        )}

        <div className="links">
          <a className="link-pill" href={listing.url} target="_blank" rel="noopener noreferrer">
            Book direct
          </a>
          <button
            type="button"
            className="link-pill"
            onClick={() => onOpenGallery(listing, 0)}
          >
            See all photos
          </button>
          {listing.minNights ? (
            <span className="field-hint" style={{ alignSelf: "center" }}>
              minimum {listing.minNights} nights
            </span>
          ) : null}
        </div>
      </div>
    </li>
  );
}
