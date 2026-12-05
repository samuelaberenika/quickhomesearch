"use client";

import { useEffect, useState } from "react";
import type { RedwoodListing } from "../lib/redwood";

/**
 * Redwood Stays publish 23 serviced apartments, allow crawling in robots.txt and
 * serve their photos from a CDN that permits hotlinking. We show them with credit
 * and link every card back to their own page rather than copying their content.
 */
export default function RedwoodSection() {
  const [listings, setListings] = useState<RedwoodListing[] | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/redwood")
      .then((r) => r.json() as Promise<{ listings: RedwoodListing[]; note?: string }>)
      .then((data) => {
        if (!live) return;
        setListings(data.listings ?? []);
        if (data.note) setNote(data.note);
      })
      .catch(() => live && setNote("Redwood Stays could not be reached."));
    return () => {
      live = false;
    };
  }, []);

  if (!listings && !note) {
    return (
      <div className="provider">
        <h2>Redwood Stays</h2>
        <p className="sub">Loading their apartments…</p>
      </div>
    );
  }

  return (
    <div className="provider">
      <div className="results-head">
        <h2>Redwood Stays — serviced apartments</h2>
        <span className="sub">
          {listings?.length ?? 0} places · photos from redwoodstays.com, credited and linked back
        </span>
      </div>
      {note && <p className="banner">{note}</p>}

      <ul className="provider-grid">
        {(listings ?? []).map((listing) => (
          <li key={listing.slug} className="provider-card">
            {listing.hero && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={listing.hero} alt={listing.name} loading="lazy" />
            )}
            <div className="provider-body">
              <h3>
                <a href={listing.url} target="_blank" rel="noopener noreferrer">
                  {listing.name}
                </a>
              </h3>
              <p className="meta">
                {listing.town && <span>{listing.town}</span>}
                {listing.sleeps && <span>· sleeps {listing.sleeps}</span>}
                {listing.bedrooms && <span>· {listing.bedrooms} bed</span>}
                {listing.bathrooms && <span>· {listing.bathrooms} bath</span>}
                {listing.photos.length > 0 && <span>· {listing.photos.length} photos</span>}
              </p>
              {listing.blurb && <p className="blurb">{listing.blurb.slice(0, 150)}…</p>}
              <p className="meta">
                {listing.bookingUrl && (
                  <a
                    className="link-pill"
                    href={listing.bookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Book direct
                  </a>
                )}
                <a
                  className="link-pill"
                  href={listing.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Full listing
                </a>
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="field-hint">
        Listed from their own site (robots.txt allows crawling). Photos remain Redwood Stays&rsquo;
        property and are shown with a link back — ask them for permission to reuse.
      </p>
    </div>
  );
}
