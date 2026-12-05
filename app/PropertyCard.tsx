"use client";

import { Card } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { Photo } from "../lib/commons";
import { formatMiles } from "../lib/distance";
import { KIND_LABEL, type Property } from "../lib/overpass";
import type { PricedProperty } from "../lib/prices";

/** One OpenStreetMap result, with the distance and price the search worked out for it. */
export type Row = Property & {
  distanceKm: number;
  pricing?: PricedProperty;
  tile: string;
};

/**
 * One OpenStreetMap result in the list.
 *
 * Its counterpart for the other source is RedwoodCard: they are separate components
 * because they are fed by different payloads, and the card is the one place that has to
 * know the difference. Everything the two have in common is in globals.css, which is what
 * keeps them looking alike.
 */
export default function PropertyCard({
  row,
  index,
  active,
  onHover,
  photo,
  blurb,
  wikidataWebsite,
  nights,
}: {
  row: Row;
  index: number;
  active: boolean;
  onHover: () => void;
  /** A licensed photo, if one was found — otherwise the card shows a map tile. */
  photo?: Photo;
  blurb?: string;
  wikidataWebsite?: string;
  nights: number;
}) {
  return (
    <Card asChild className={`card${active ? " is-active" : ""}`}>
      <li data-row={row.id} onMouseEnter={onHover}>
        <div className="pin" aria-hidden="true">
          {index + 1}
        </div>

        <figure className="thumb">
          {photo ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt={`Photo of ${row.name}`} loading="lazy" />
              <figcaption>
                <a href={photo.pageUrl} target="_blank" rel="noopener noreferrer">
                  {photo.source}
                </a>{" "}
                · {photo.licence} · {photo.author.slice(0, 40)}
              </figcaption>
            </>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={row.tile} alt="" loading="lazy" className="tile" />
              <figcaption>Map tile · no licensed photo yet</figcaption>
            </>
          )}
        </figure>

        <div className="detail">
          <h3>{row.name}</h3>

          <div className="listing-meta">
            <span className="provider-badge">{KIND_LABEL[row.kind]}</span>
            {row.pricing?.rating ? (
              <span className="reviews">
                <span className="rating">{row.pricing.rating.toFixed(1)}/5</span>
                {row.pricing.reviews
                  ? `${row.pricing.reviews.toLocaleString("en-GB")} reviews`
                  : ""}
              </span>
            ) : (
              <span className="reviews muted">no guest rating yet</span>
            )}
            <span className="where">
              {formatMiles(row.distanceKm)} from centre
              {row.address ? ` · ${row.address}` : ""}
            </span>
            {row.stars ? (
              <span className="stars" title={`${row.stars} stars`}>
                {"★".repeat(Math.round(row.stars))}
              </span>
            ) : null}
          </div>

          {row.pricing ? (
            <div className="price-block">
              <div className="price-headline">
                <span className="price-total">
                  £{row.pricing.bestTotal ?? row.pricing.offers[0]?.total ?? "—"}
                </span>
                <span className="price-total-label">
                  cheapest total for {nights} night{nights === 1 ? "" : "s"}
                </span>
              </div>
              <div className="price-sub">
                {row.pricing.offers[0]?.perNight ? (
                  <span>from £{row.pricing.offers[0].perNight} per night</span>
                ) : null}
                {row.pricing.offers.some((o) => o.freeCancellation) ? (
                  <span className="flag flag-good">free cancellation available</span>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="field-hint">
              No live price — the booking links below show what it costs.
            </p>
          )}

          <div className="room-details">
            <h4>About this listing</h4>
            <ul>
              {row.stars ? (
                <li>
                  {row.stars}-star {KIND_LABEL[row.kind].toLowerCase()}
                </li>
              ) : null}
              <li>Listed on OpenStreetMap</li>
              {row.website ? <li className="is-good">Has its own website</li> : null}
              {row.phone ? <li>Phone {row.phone}</li> : null}
            </ul>
          </div>

          <div className="links">
            {row.pricing?.offers.slice(0, 6).map((offer) => (
              <a
                key={`${offer.source}-${offer.link}`}
                className="link-pill"
                href={offer.link}
                target="_blank"
                rel="noopener noreferrer"
              >
                {offer.source}
                {offer.total ? ` · £${offer.total}` : offer.perNight ? ` · £${offer.perNight}/night` : ""}
                {offer.freeCancellation ? " · free cancel" : ""}
              </a>
            ))}
            {row.website && (
              <a
                className="link-pill"
                href={row.website}
                target="_blank"
                rel="noopener noreferrer"
              >
                Property website
              </a>
            )}
            {row.phone && (
              <a className="link-pill" href={`tel:${row.phone.replace(/\s/g, "")}`}>
                {row.phone}
              </a>
            )}
          </div>

          <Accordion type="single" collapsible className="facts">
            <AccordionItem value="facts">
              <AccordionTrigger>Everything we know</AccordionTrigger>
              <AccordionContent>
                {blurb && <p className="blurb">{blurb}</p>}
                <dl>
                  {Object.entries(row.tags)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([key, value]) => (
                      <div key={key}>
                        <dt>{key}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                </dl>
                <p className="meta">
                  <a
                    className="link-pill"
                    href={row.osmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    OpenStreetMap record
                  </a>
                  {row.tags.wikidata && (
                    <a
                      className="link-pill"
                      href={`https://www.wikidata.org/wiki/${row.tags.wikidata}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Wikidata
                    </a>
                  )}
                  {wikidataWebsite && (
                    <a
                      className="link-pill"
                      href={wikidataWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Official site
                    </a>
                  )}
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </li>
    </Card>
  );
}
