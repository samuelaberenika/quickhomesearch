"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { geocode, type Place } from "../lib/geocode";
import {
  KINDS,
  searchArea,
  type Kind,
  type Property,
} from "../lib/overpass";
import { distanceKm, formatMiles } from "../lib/distance";
import { PROVIDERS, PROVIDERS_BY_RATING, type LinkQuery } from "../lib/links";
import { matchProperty } from "../lib/match";
import type { PricedProperty, PriceResult } from "../lib/prices";
import { suggest, type Suggestion } from "../lib/suggest";
import { enrichRows, type Enrichment } from "../lib/enrich";
import { osmTile } from "../lib/tiles";
import MapPanel, { type MapPin } from "./MapPanel";
import RedwoodCard from "./RedwoodCard";
import PhotoGallery from "./PhotoGallery";
import { stayPricing, nearbyListings, type RedwoodListing } from "../lib/redwood";
import { searchAreaNominatim } from "../lib/nominatim";
import { CURRENCIES } from "../lib/money";
import WhereInput from "./WhereInput";
import { MapPinned } from "lucide-react";
import {
  AppleSpotlight,
  type SpotlightItem,
  type SpotlightShortcut,
} from "../components/ui/apple-spotlight";

type Row = Property & { distanceKm: number; pricing?: PricedProperty; tile: string };

/** A Redwood Stays apartment, placed by its real coordinates. */
type RedwoodRow = { listing: RedwoodListing; distanceKm: number };

const KIND_LABEL: Record<Kind, string> = {
  hotel: "Hotel",
  apartment: "Apartment",
  hostel: "Hostel",
  guest_house: "Guest house",
  chalet: "Chalet",
};

const STORE_KEY = "qhs:last-search";

/** One-tap towns, shown as the spotlight's shortcuts. */
const SPOTLIGHT_TOWNS = ["London", "Manchester", "Birmingham", "Edinburgh"];

function isoIn(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

type Saved = {
  place: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  radiusKm: number;
};

export default function SearchApp({
  pricesEnabled,
  passcodeSet,
}: {
  pricesEnabled: boolean;
  passcodeSet: boolean;
}) {
  const [place, setPlace] = useState("");
  const [checkIn, setCheckIn] = useState(isoIn(21));
  const [checkOut, setCheckOut] = useState(isoIn(24));
  const [adults, setAdults] = useState(2);
  const [radiusKm, setRadiusKm] = useState(5);
  const [kinds, setKinds] = useState<Kind[]>([...KINDS]);

  const [centre, setCentre] = useState<Place | null>(null);
  // A place chosen from the suggestions carries its coordinates: skip the geocode.
  const [picked, setPicked] = useState<Suggestion | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [priceNote, setPriceNote] = useState<string | null>(null);
  const [priceInfo, setPriceInfo] = useState<PriceResult | null>(null);
  const [enrichment, setEnrichment] = useState<Record<string, Enrichment>>({});

  const [sort, setSort] = useState<"distance" | "name" | "price">("distance");
  const [onlyWithWebsite, setOnlyWithWebsite] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [autoSubmit, setAutoSubmit] = useState(0);
  const [redwood, setRedwood] = useState<RedwoodRow[] | null>(null);
  const [rates, setRates] = useState<Record<string, number>>({});
  const [currency, setCurrency] = useState<string>("GBP");
  const [gallery, setGallery] = useState<{ listing: RedwoodListing; index: number } | null>(null);

  const resultsRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw) as Saved;
      setPlace(saved.place ?? "");
      setCheckIn(saved.checkIn ?? isoIn(21));
      setCheckOut(saved.checkOut ?? isoIn(24));
      setAdults(saved.adults ?? 2);
      setRadiusKm(saved.radiusKm ?? 5);
    } catch {
      /* ignore a corrupt entry */
    }
  }, []);

  /** Redwood Stays' apartments, kept to this radius by their real coordinates. */
  const loadRedwood = useCallback(
    (found: Place) => {
      fetch("/api/redwood")
        .then(
          (r) =>
            r.json() as Promise<{ listings: RedwoodListing[]; rates: Record<string, number> }>,
        )
        .then((data) => {
          setRates(data.rates ?? {});
          setRedwood(nearbyListings(data.listings ?? [], found, radiusKm));
        })
        .catch(() => setRedwood([]));
    },
    [radiusKm],
  );

  const runSearch = useCallback(
    async (event?: React.FormEvent) => {
      event?.preventDefault();
      if (!place.trim()) return;
      setBusy(true);
      setError(null);
      setPriceNote(null);
      setPriceInfo(null);
      setActiveId(null);
      setRedwood(null);

      try {
        setStage("Looking up the place…");
        const chosen = picked && picked.short === place.trim() ? picked : null;
        const found: Place = chosen
          ? { lat: chosen.lat, lon: chosen.lon, label: chosen.short, short: chosen.short }
          : await geocode(place);
        setCentre(found);

        // Their own listings do not depend on Overpass — start them now.
        void loadRedwood(found);

        let properties: Property[];
        try {
          properties = await searchArea(
            found.lat,
            found.lon,
            radiusKm * 1000,
            kinds,
            (attempt, host, total) =>
              setStage(`Searching places — ${host} (${attempt} of ${total})…`),
            // Only two mirrors from here: the server route covers the full list, and
            // the user should not wait half a minute before the fallback starts.
            { maxAttempts: 2, timeoutMs: 7000 },
          );
        } catch (clientError) {
          // Overpass rate-limits and blocks whole networks; it is often down for the
          // browser *and* for our server at once. Nominatim holds the same
          // OpenStreetMap data and answers inside a bounded box.
          setStage("Overpass is busy — asking OpenStreetMap's main search instead…");
          let fallback: Property[] | null = null;
          try {
            fallback = await searchAreaNominatim(found.lat, found.lon, radiusKm * 1000, kinds);
          } catch {
            fallback = null;
          }

          if (fallback) {
            properties = fallback;
          } else {
            // Last try, from a different network entirely.
            setStage("Trying from the server…");
            const res = await fetch("/api/places", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                lat: found.lat,
                lon: found.lon,
                radiusM: radiusKm * 1000,
                types: kinds,
              }),
            });
            const data = (await res.json()) as { properties?: Property[] };
            if (!data.properties?.length) throw clientError;
            properties = data.properties;
          }
        }

        const ranked: Row[] = properties
          .map((p) => ({
            ...p,
            distanceKm: distanceKm(found, p),
            tile: osmTile(p.lat, p.lon),
          }))
          .filter((p) => p.distanceKm <= radiusKm * 1.25)
          .sort((a, b) => a.distanceKm - b.distanceKm);
        setRows(ranked);
        setEnrichment({});

        // Photos run after the list is on screen and never block it.
        enrichRows(ranked, (id, patch) =>
          setEnrichment((current) => ({ ...current, [id]: { ...current[id], ...patch } })),
        ).catch(() => undefined);

        localStorage.setItem(
          STORE_KEY,
          JSON.stringify({ place, checkIn, checkOut, adults, radiusKm } satisfies Saved),
        );

        // Prices are optional: a failure here must not sink the results.
        fetch("/api/prices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ place: found.short, checkIn, checkOut, adults }),
        })
          .then((r) => r.json() as Promise<PriceResult>)
          .then((prices) => {
            setPriceInfo(prices);
            if (prices.note) setPriceNote(prices.note);
            if (!prices.properties?.length) return;
            setRows((current) =>
              (current ?? []).map((row) => {
                const hit = matchProperty(row, prices.properties);
                return hit ? { ...row, pricing: hit } : row;
              }),
            );
          })
          .catch(() => setPriceNote("Price lookup unavailable — site links still work."));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Search failed.");
        setRows(null);
      } finally {
        setBusy(false);
        setStage(null);
      }
    },
    [place, picked, radiusKm, kinds, checkIn, checkOut, adults, loadRedwood],
  );

  // Cmd/Ctrl+K — or "/" when not already typing — opens the spotlight.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSpotlightOpen(true);
      } else if (event.key === "/" && !typing) {
        event.preventDefault();
        setSpotlightOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A spotlight pick sets place/picked and asks for one search, once state has settled.
  useEffect(() => {
    if (!autoSubmit) return;
    setAutoSubmit(0);
    void runSearch();
  }, [autoSubmit, runSearch]);

  const closeSpotlight = useCallback(() => setSpotlightOpen(false), []);

  const pickFromSpotlight = useCallback((place: Suggestion) => {
    setPlace(place.short);
    setPicked(place);
    setSpotlightOpen(false);
    setAutoSubmit((n) => n + 1);
  }, []);

  const chooseSpotlightTown = useCallback((name: string) => {
    setPlace(name);
    setPicked(null);
    setSpotlightOpen(false);
    setAutoSubmit((n) => n + 1);
  }, []);

  const spotlightSearch = useCallback(
    async (query: string): Promise<SpotlightItem[]> => {
      const found = await suggest(query);
      return found.map((s) => ({
        id: s.id,
        label: s.short,
        description: s.detail,
        icon: <MapPinned />,
        onSelect: () => pickFromSpotlight(s),
      }));
    },
    [pickFromSpotlight],
  );

  const spotlightShortcuts: SpotlightShortcut[] = useMemo(
    () =>
      SPOTLIGHT_TOWNS.map((town) => ({
        label: town,
        icon: <MapPinned />,
        onSelect: () => chooseSpotlightTown(town),
      })),
    [chooseSpotlightTown],
  );

  const visible = useMemo(() => {
    const list = (rows ?? []).filter((r) => !onlyWithWebsite || r.website);
    const sorted = [...list];
    if (sort === "distance") sorted.sort((a, b) => a.distanceKm - b.distanceKm);
    if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "price")
      sorted.sort(
        (a, b) => (a.pricing?.bestTotal ?? Infinity) - (b.pricing?.bestTotal ?? Infinity),
      );
    return sorted;
  }, [rows, sort, onlyWithWebsite]);

  const nights = Math.max(
    1,
    Math.round(
      (new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime()) /
        864e5,
    ),
  );

  /** OpenStreetMap places and Redwood apartments are one list, sorted together. */
  const merged = useMemo(() => {
    const osm = visible.map((row) => ({
      kind: "osm" as const,
      id: row.id,
      name: row.name,
      distanceKm: row.distanceKm,
      row,
    }));
    const rw = (redwood ?? []).map((entry) => ({
      kind: "redwood" as const,
      id: `rw-${entry.listing.id}`,
      name: entry.listing.name,
      distanceKm: entry.distanceKm,
      entry,
    }));
    const all = [...osm, ...rw];
    if (sort === "name") all.sort((a, b) => a.name.localeCompare(b.name));
    else all.sort((a, b) => a.distanceKm - b.distanceKm);
    return all;
  }, [visible, redwood, sort]);

  const pins: MapPin[] = useMemo(
    () => [
      ...visible.map((r) => ({ id: r.id, lat: r.lat, lon: r.lon, label: r.name })),
      ...(redwood ?? []).map((e) => ({
        id: `rw-${e.listing.id}`,
        lat: e.listing.lat as number,
        lon: e.listing.lng as number,
        label: e.listing.name,
      })),
    ],
    [visible, redwood],
  );

  const linkQuery: LinkQuery | null = place.trim()
    ? { place: place.trim(), city: picked?.city, checkIn, checkOut, adults }
    : null;

  const bestValue = useMemo(() => {
    const priced = (rows ?? []).filter((r) => r.pricing?.bestTotal);
    if (!priced.length) return null;
    return priced.reduce((a, b) => (a.pricing!.bestTotal! <= b.pricing!.bestTotal! ? a : b));
  }, [rows]);

  function focusRow(id: string) {
    setActiveId(id);
    requestAnimationFrame(() => {
      const node = resultsRef.current?.querySelector<HTMLElement>(`[data-row="${id}"]`);
      node?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  /** A real photo when one is licensed, otherwise a map tile of the exact spot. */
  function thumbOf(row: Row) {
    return enrichment[row.id]?.photos?.[0];
  }

  return (
    <>
      <header className="masthead">
        <h1>Quick Home Search</h1>
        <p>
          Every hotel, apartment, hostel and cottage around a UK postcode or landmark — then
          jump to the sites that sell them, dates already filled in.
        </p>
        <button
          type="button"
          className="btn-ghost"
          style={{ marginLeft: "auto" }}
          onClick={() => setSpotlightOpen(true)}
        >
          Spotlight search ⌘K
        </button>
      </header>

      {!passcodeSet && (
        <p className="banner">
          No passcode is set. Anyone with the URL can search — set <code>APP_PASSCODE</code> in
          the deployment settings to lock it.
        </p>
      )}

      <form className="search-panel" onSubmit={runSearch}>
        <div className="search-grid">
          <WhereInput
            value={place}
            onChange={(next) => {
              setPlace(next);
              setPicked(null);
            }}
            onPick={setPicked}
          />
          <div className="field">
            <label htmlFor="checkin">Check in</label>
            <input
              id="checkin"
              type="date"
              value={checkIn}
              min={isoIn(0)}
              onChange={(e) => setCheckIn(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="checkout">Check out</label>
            <input
              id="checkout"
              type="date"
              value={checkOut}
              min={checkIn}
              onChange={(e) => setCheckOut(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="adults">Adults</label>
            <select
              id="adults"
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="controls">
          <div className="chips" role="group" aria-label="Property types">
            {KINDS.map((kind) => {
              const on = kinds.includes(kind);
              return (
                <button
                  key={kind}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  onClick={() =>
                    setKinds((current) =>
                      current.includes(kind)
                        ? current.filter((k) => k !== kind)
                        : [...current, kind],
                    )
                  }
                >
                  {KIND_LABEL[kind]}
                </button>
              );
            })}
          </div>

          <label className="radius">
            Within
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              aria-label="Search radius in kilometres"
            />
            <strong>{radiusKm} km</strong>
          </label>

          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Searching…" : "Search"}
          </button>
        </div>

        {busy && stage && (
          <p className="field-hint" role="status" style={{ marginTop: 10 }}>
            {stage}
          </p>
        )}
      </form>

      {error && (
        <p className="banner" role="alert">
          {error}
        </p>
      )}

      {(rows || redwood) && (
        <div className="layout">
          <section aria-live="polite">
            <div className="results-head">
              <h2>
                {merged.length} place{merged.length === 1 ? "" : "s"} near{" "}
                {centre?.short ?? place}
              </h2>
              <span className="sub">
                {radiusLabel(radiusKm)} radius · OpenStreetMap + Redwood Stays
              </span>
            </div>

            {linkQuery && (
              <>
                <div className="links" style={{ marginBottom: 6 }}>
                  {PROVIDERS.map((p) => (
                    <span key={p.id} className="provider-link">
                      <a
                        className="link-pill"
                        href={p.build(linkQuery)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={
                          p.prefill === "dates"
                            ? `Opens ${p.label} with your dates applied.`
                            : p.prefill === "place"
                              ? `Opens ${p.label} searching this area — check the dates.`
                              : `Opens the ${p.label} search page — enter the place and dates.`
                        }
                      >
                        {p.label}
                        {p.prefill === "dates" && (
                          <span className="tp" title="Dates pre-filled">
                            ✓ dates
                          </span>
                        )}
                      </a>
                      <a
                        className="tp-badge"
                        href={p.reviews.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Trustpilot ${p.trustpilot}/5 from ${p.reviews.count.toLocaleString("en-GB")} reviews — read them`}
                      >
                        {p.trustpilot.toFixed(1)}★ {reviewsLabel(p.reviews.count)}
                      </a>
                    </span>
                  ))}
                </div>
                <p className="field-hint" style={{ marginBottom: 14 }}>
                  ✓ dates = opens with your check-in and check-out already set. The others open
                  on the right area; confirm the dates there. The ★ figure is the site&rsquo;s
                  Trustpilot score and review count (read 5 Dec 2026) — tap it to read the reviews.
                </p>
              </>
            )}

            {priceNote && <p className="banner">{priceNote}</p>}

            {priceInfo && priceInfo.properties.length > 0 && (
              <p className="results-head sub" style={{ marginTop: -4 }}>
                Prices from {priceInfo.provider} · {priceInfo.properties.length} matched ·{" "}
                {bestValue ? `cheapest total £${bestValue.pricing?.bestTotal}` : "no totals"}
              </p>
            )}

            <div className="filters">
              <label>
                Sort{" "}
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                >
                  <option value="distance">Nearest first</option>
                  <option value="name">Name A–Z</option>
                  <option value="price" disabled={!pricesEnabled}>
                    Cheapest first
                  </option>
                </select>
              </label>
              <label>
                Prices in{" "}
                <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={onlyWithWebsite}
                  onChange={(e) => setOnlyWithWebsite(e.target.checked)}
                />{" "}
                With a website listed
              </label>
            </div>

            {merged.length === 0 ? (
              <div className="empty">
                <strong>Nothing found</strong>
                Widen the radius, re-enable a property type, or try the nearest town.
              </div>
            ) : (
              <ol className="cards" ref={resultsRef}>
                {merged.map((item, index) => {
                  if (item.kind === "redwood") {
                    return (
                      <RedwoodCard
                        key={item.id}
                        listing={item.entry.listing}
                        distanceKm={item.distanceKm}
                        index={index}
                        stay={
                          item.entry.listing.price
                            ? stayPricing(item.entry.listing.price, nights, adults)
                            : undefined
                        }
                        currency={currency}
                        rates={rates}
                        active={item.id === activeId}
                        onOpenGallery={(listing, i) => setGallery({ listing, index: i })}
                        onHover={() => setActiveId(item.id)}
                      />
                    );
                  }
                  const row = item.row;
                  return (
                  <li
                    key={row.id}
                    data-row={row.id}
                    className={`card${row.id === activeId ? " is-active" : ""}`}
                    onMouseEnter={() => setActiveId(row.id)}
                  >
                    <div className="pin" aria-hidden="true">
                      {index + 1}
                    </div>
                    <figure className="thumb">
                      {thumbOf(row) ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={thumbOf(row)!.url}
                            alt={`Photo of ${row.name}`}
                            loading="lazy"
                          />
                          <figcaption>
                            <a
                              href={thumbOf(row)!.pageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {thumbOf(row)!.source}
                            </a>{" "}
                            · {thumbOf(row)!.licence} · {thumbOf(row)!.author.slice(0, 40)}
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
                    <div>
                      <h3>{row.name}</h3>
                      <div className="meta">
                        <span className="tag">{KIND_LABEL[row.kind]}</span>
                        {row.stars ? (
                          <span className="stars" title={`${row.stars} stars`}>
                            {"★".repeat(Math.round(row.stars))}
                          </span>
                        ) : null}
                        <span>{formatMiles(row.distanceKm)} from centre</span>
                        {row.address && <span>· {row.address}</span>}
                      </div>

                      {row.pricing && (
                        <div className="meta" style={{ marginBottom: 6 }}>
                          <span className="price">
                            £{row.pricing.bestTotal ?? row.pricing.offers[0]?.total ?? "—"}
                          </span>
                          <span>best total</span>
                          {row.pricing.rating && <span>· {row.pricing.rating}/5 guest rating</span>}
                        </div>
                      )}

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

                      <details className="facts">
                        <summary>Everything we know</summary>
                        {enrichment[row.id]?.wikidata?.description && (
                          <p className="blurb">{enrichment[row.id]?.wikidata?.description}</p>
                        )}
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
                          {enrichment[row.id]?.wikidata?.website && (
                            <a
                              className="link-pill"
                              href={enrichment[row.id]?.wikidata?.website}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Official site
                            </a>
                          )}
                        </p>
                      </details>
                    </div>
                  </li>
                  );
                })}
              </ol>
            )}
          </section>

          <aside className="map-shell">
            <MapPanel
              center={centre ?? { lat: 50.37, lon: -4.14 }}
              pins={pins}
              activeId={activeId}
              onSelect={focusRow}
            />
          </aside>
        </div>
      )}

      <AppleSpotlight
        isOpen={spotlightOpen}
        handleClose={closeSpotlight}
        placeholder="Where to? London, Manchester, Birmingham…"
        search={spotlightSearch}
        shortcuts={spotlightShortcuts}
      />

      {gallery && (
        <PhotoGallery
          photos={gallery.listing.photos}
          title={gallery.listing.name}
          index={gallery.index}
          onIndex={(next) =>
            setGallery((current) => (current ? { ...current, index: next } : current))
          }
          onClose={() => setGallery(null)}
        />
      )}

      <section className="reviews-section" aria-labelledby="reviews-heading">
        <div className="results-head">
          <h2 id="reviews-heading">Booking-site reviews</h2>
          <span className="sub">best rated first · Trustpilot, read 5 Dec 2026</span>
        </div>
        <p className="sub" style={{ marginTop: -4 }}>
          What travellers report about each platform, with its Trustpilot score and review count.
          Tap a score to read the reviews themselves. A score is about the company you book with —
          not about a particular property.
        </p>

        <ul className="reviews-grid">
          {PROVIDERS_BY_RATING.map((p) => (
            <li key={p.id} className="review-card">
              <div className="review-head">
                <strong>{p.label}</strong>
                <a
                  className="tp-badge"
                  href={p.reviews.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Trustpilot ${p.trustpilot}/5 from ${p.reviews.count.toLocaleString("en-GB")} reviews — read them`}
                >
                  {p.trustpilot.toFixed(1)}★ {reviewsLabel(p.reviews.count)}
                </a>
              </div>
              <p>{p.note}</p>
              <div className="meta">
                <span className="tag">{prefillLabel(p.prefill)}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <footer className="footnote">
        <span>
          Property data © OpenStreetMap contributors (ODbL). Prices are indicative and come from
          third-party search results — always confirm on the booking site.
        </span>
        <span>Links open the site&rsquo;s own search with your dates applied.</span>
      </footer>
    </>
  );
}

function radiusLabel(km: number): string {
  return `${km} km / ${Math.round(km * 0.621371)} mi`;
}

/** 140,389 → "140k", 1689 → "1.7k", 594 → "594". */
function reviewsLabel(n: number): string {
  if (n < 1000) return `${n}`;
  const k = n / 1000;
  return `${k >= 10 ? Math.round(k) : Math.round(k * 10) / 10}k`;
}

function prefillLabel(prefill: "dates" | "place" | "none"): string {
  if (prefill === "dates") return "link opens with your dates";
  if (prefill === "place") return "link opens this area · confirm dates";
  return "link opens the search page";
}
