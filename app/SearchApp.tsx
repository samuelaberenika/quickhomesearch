"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { geocode, type Place } from "../lib/geocode";
import { KINDS, overpassJson, searchArea, type Kind, type Property } from "../lib/overpass";
import { DEFAULT_NEARBY, nearbyAmenities, nearbyViaNominatim, type NearbyHit } from "../lib/nearby";
import CurrencyConverter from "./CurrencyConverter";
import NearbyPanel from "./NearbyPanel";
import { distanceKm, formatMiles } from "../lib/distance";
import { PROVIDERS, PROVIDERS_BY_RATING, type LinkQuery } from "../lib/links";
import { matchProperty } from "../lib/match";
import type { PricedProperty, PriceResult } from "../lib/prices";
import { type Suggestion } from "../lib/suggest";
import { enrichRows, type Enrichment } from "../lib/enrich";
import { osmTile } from "../lib/tiles";
import MapPanel, { type MapPin } from "./MapPanel";
import RedwoodCard from "./RedwoodCard";
import PhotoGallery from "./PhotoGallery";
import { stayPricing, nearbyListings, bigGuestyImage, type RedwoodListing } from "../lib/redwood";
import { searchAreaNominatim } from "../lib/nominatim";
import { CURRENCIES, convert } from "../lib/money";
import LiquidSearch from "../components/ui/liquid-search";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";

type Row = Property & { distanceKm: number; pricing?: PricedProperty; tile: string };

/** A Redwood Stays apartment, placed by its real coordinates. */
type RedwoodRow = { listing: RedwoodListing; distanceKm: number };

/** One line in the results list, whichever source it came from. */
type Merged =
  | { kind: "osm"; id: string; name: string; distanceKm: number; row: Row }
  | { kind: "redwood"; id: string; name: string; distanceKm: number; entry: RedwoodRow };

const KIND_LABEL: Record<Kind, string> = {
  hotel: "Hotel",
  apartment: "Apartment",
  hostel: "Hostel",
  guest_house: "Guest house",
  chalet: "Chalet",
};

/**
 * Plain-English definitions, for anyone who has not booked this kind of place before.
 * Shown on each chip as a tooltip and listed in full under the type chips.
 */
const KIND_DEFINITION: Record<Kind, string> = {
  hotel: "A staffed building of individual rooms, usually with a reception, daily housekeeping and often a bar or restaurant. You book a room, not the whole place.",
  apartment: "A self-contained flat with its own kitchen and living space, often with no reception. Best when you want to cook and settle in for longer.",
  hostel: "Cheap shared accommodation — usually dormitory beds with shared bathrooms and a shared kitchen, though most hostels also have private rooms.",
  guest_house: "A private home with a few rooms let to guests, run by the owners. Breakfast is often included and it feels more personal than a hotel.",
  chalet: "A wooden lodge or holiday home, usually self-catering and often in the countryside. You normally get the whole building.",
};

const STORE_KEY = "qhs:last-search";

/** How far out the amenity lookup looks. Small on purpose: the nearest of each is the point. */
const NEARBY_RADIUS_KM = 3;

/** One-tap towns, shown under the search bar. */
const POPULAR_TOWNS = ["London", "Manchester", "Birmingham", "Edinburgh"];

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
  rooms: number;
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
  const [rooms, setRooms] = useState(1);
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

  // Post-search filters: they narrow what is already on screen, no new search.
  const [sort, setSort] = useState<"distance" | "name" | "price" | "rating">("distance");
  const [kindFilter, setKindFilter] = useState<Kind | "all">("all");
  const [onlyWithWebsite, setOnlyWithWebsite] = useState(false);
  // Held as strings so the boxes can be empty, which means "no bound".
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");

  const [activeId, setActiveId] = useState<string | null>(null);
  const [autoSubmit, setAutoSubmit] = useState(0);
  const [redwood, setRedwood] = useState<RedwoodRow[] | null>(null);
  const [rates, setRates] = useState<Record<string, number>>({});
  const [rateMeta, setRateMeta] = useState<{
    date: string | null;
    ecb: string[];
    otherUpdated: string | null;
  }>({ date: null, ecb: [], otherUpdated: null });
  const [currency, setCurrency] = useState<string>("GBP");
  const [gallery, setGallery] = useState<{ listing: RedwoodListing; index: number } | null>(null);

  const [nearbyCats, setNearbyCats] = useState<string[]>([...DEFAULT_NEARBY]);
  const [nearbyHits, setNearbyHits] = useState<NearbyHit[] | null>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [nearbyNote, setNearbyNote] = useState<string | null>(null);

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
      setRooms(saved.rooms ?? 1);
      setRadiusKm(saved.radiusKm ?? 5);
    } catch {
      /* ignore a corrupt entry */
    }
  }, []);

  /** One rate table for the whole site, not a per-search cost. */
  useEffect(() => {
    fetch("/api/rates")
      .then(
        (r) =>
          r.json() as Promise<{
            rates?: Record<string, number>;
            date?: string | null;
            ecb?: string[];
            otherUpdated?: string | null;
          }>,
      )
      .then((data) => {
        setRates(data.rates ?? {});
        setRateMeta({
          date: data.date ?? null,
          ecb: data.ecb ?? [],
          otherUpdated: data.otherUpdated ?? null,
        });
      })
      .catch(() => undefined);
  }, []);

  /** Redwood Stays' apartments, kept to this radius by their real coordinates. */
  const loadRedwood = useCallback(
    (found: Place) => {
      fetch("/api/redwood")
        .then((r) => r.json() as Promise<{ listings: RedwoodListing[] }>)
        .then((data) => {
          // Rates come from /api/rates — the full table, not this call's shortlist.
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
          JSON.stringify({
            place,
            checkIn,
            checkOut,
            adults,
            rooms,
            radiusKm,
          } satisfies Saved),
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
    [place, picked, radiusKm, kinds, checkIn, checkOut, adults, rooms, loadRedwood],
  );

  // A suggestion pick sets place/picked and asks for one search, once state has settled.
  useEffect(() => {
    if (!autoSubmit) return;
    setAutoSubmit(0);
    void runSearch();
  }, [autoSubmit, runSearch]);

  const pickFromSearch = useCallback((suggestion: Suggestion) => {
    setPlace(suggestion.short);
    setPicked(suggestion);
    setAutoSubmit((n) => n + 1);
  }, []);

  const chooseTown = useCallback((name: string) => {
    setPlace(name);
    setPicked(null);
    setAutoSubmit((n) => n + 1);
  }, []);

  /** Only the OSM rows and the two pre-search filters; ordering happens in `merged`. */
  const visible = useMemo(
    () =>
      (rows ?? [])
        .filter((r) => !onlyWithWebsite || r.website)
        .filter((r) => kindFilter === "all" || r.kind === kindFilter),
    [rows, onlyWithWebsite, kindFilter],
  );

  /** Redwood's flats are apartments, so a type filter has to apply to them too. */
  const visibleRedwood = useMemo(
    () => (kindFilter === "all" || kindFilter === "apartment" ? (redwood ?? []) : []),
    [redwood, kindFilter],
  );

  const nights = Math.max(
    1,
    Math.round(
      (new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime()) /
        864e5,
    ),
  );

  /**
   * What a stay costs, in sterling, when we know it: the price provider's best total for
   * an OpenStreetMap place, or Redwood's own total for the nights and guests chosen.
   */
  const priceOf = useCallback(
    (item: Merged): number | null => {
      if (item.kind === "redwood") {
        const price = item.entry.listing.price;
        return price ? stayPricing(price, nights, adults).total : null;
      }
      return item.row.pricing?.bestTotal ?? null;
    },
    [nights, adults],
  );

  /**
   * Guest ratings arrive on two scales — Redwood publishes out of 10, the price provider
   * out of 5 — so both are normalised to 0–1 before anything is compared.
   */
  const ratingOf = useCallback((item: Merged): number | null => {
    if (item.kind === "redwood") {
      const reviews = item.entry.listing.reviews;
      return reviews && reviews.total > 0 ? reviews.avg / 10 : null;
    }
    const rating = item.row.pricing?.rating;
    return typeof rating === "number" ? rating / 5 : null;
  }, []);

  /** The price boxes are in the currency on screen; the prices themselves are sterling. */
  const bounds = useMemo(() => {
    const toGbp = (raw: string): number | null => {
      if (raw.trim() === "") return null;
      const value = Number(raw);
      if (!Number.isFinite(value)) return null;
      // Matches how prices are shown: with no rate for the chosen currency both the
      // label and this comparison fall back to sterling, so they stay consistent.
      return convert(value, currency, "GBP", rates) ?? value;
    };
    return { min: toGbp(priceMin), max: toGbp(priceMax) };
  }, [priceMin, priceMax, currency, rates]);

  const priceFilterOn = bounds.min !== null || bounds.max !== null;

  /** OpenStreetMap places and Redwood apartments, as one list. */
  const allResults = useMemo(() => {
    const osm: Merged[] = visible.map((row) => ({
      kind: "osm",
      id: row.id,
      name: row.name,
      distanceKm: row.distanceKm,
      row,
    }));
    const rw: Merged[] = visibleRedwood.map((entry) => ({
      kind: "redwood",
      id: `rw-${entry.listing.id}`,
      name: entry.listing.name,
      distanceKm: entry.distanceKm,
      entry,
    }));
    return [...osm, ...rw];
  }, [visible, visibleRedwood]);

  /** Both sources, filtered by the price range, then ordered by the chosen sort. */
  const merged = useMemo(() => {
    const kept = priceFilterOn
      ? allResults.filter((item) => {
          const price = priceOf(item);
          if (price === null) return false; // an unknown price cannot be inside a range
          if (bounds.min !== null && price < bounds.min) return false;
          if (bounds.max !== null && price > bounds.max) return false;
          return true;
        })
      : allResults;

    const sorted = [...kept];
    if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "price")
      // Unknown prices sort last rather than being treated as free, or as infinite.
      sorted.sort((a, b) => (priceOf(a) ?? Infinity) - (priceOf(b) ?? Infinity));
    else if (sort === "rating")
      sorted.sort((a, b) => (ratingOf(b) ?? -1) - (ratingOf(a) ?? -1));
    else sorted.sort((a, b) => a.distanceKm - b.distanceKm);
    return sorted;
  }, [allResults, sort, priceFilterOn, bounds, priceOf, ratingOf]);

  /** Results a price range had to drop because nothing is known about their price. */
  const hiddenForPrice = priceFilterOn
    ? allResults.filter((item) => priceOf(item) === null).length
    : 0;

  const pins: MapPin[] = useMemo(
    () => [
      ...visible.map((r) => ({ id: r.id, lat: r.lat, lon: r.lon, label: r.name })),
      ...visibleRedwood.map((e) => ({
        id: `rw-${e.listing.id}`,
        lat: e.listing.lat as number,
        lon: e.listing.lng as number,
        label: e.listing.name,
      })),
    ],
    [visible, visibleRedwood],
  );

  const linkQuery: LinkQuery | null = place.trim()
    ? { place: place.trim(), city: picked?.city, checkIn, checkOut, adults, rooms }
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

  /** Whose surroundings the nearby panel describes: the result you are on, else the centre. */
  const nearbySubject = useMemo(() => {
    if (activeId) {
      const row = (rows ?? []).find((r) => r.id === activeId);
      if (row) return { lat: row.lat, lon: row.lon, label: row.name };
      const flat = (redwood ?? []).find((entry) => `rw-${entry.listing.id}` === activeId);
      if (flat && typeof flat.listing.lat === "number" && typeof flat.listing.lng === "number") {
        return { lat: flat.listing.lat, lon: flat.listing.lng, label: flat.listing.name };
      }
    }
    if (!centre) return null;
    return { lat: centre.lat, lon: centre.lon, label: centre.short ?? place };
  }, [activeId, rows, redwood, centre, place]);

  // A different subject means the distances on screen are about somewhere else.
  useEffect(() => {
    setNearbyHits(null);
    setNearbyNote(null);
  }, [activeId, centre]);

  const runNearby = useCallback(async () => {
    if (!nearbySubject) return;
    setNearbyBusy(true);
    setNearbyNote(null);
    const radiusM = NEARBY_RADIUS_KM * 1000;
    try {
      let hits: NearbyHit[];
      try {
        // Two mirrors from the browser first: this is the richest answer.
        hits = await nearbyAmenities(
          nearbySubject.lat,
          nearbySubject.lon,
          radiusM,
          nearbyCats,
          (query) => overpassJson(query, { maxAttempts: 2, timeoutMs: 9000 }),
        );
      } catch {
        // Overpass rate-limits and blocks whole networks and is often down for the
        // browser *and* for our server at once. Nominatim holds the same data.
        try {
          hits = await nearbyViaNominatim(
            nearbySubject.lat,
            nearbySubject.lon,
            radiusM,
            nearbyCats,
            async (url) => {
              const res = await fetch(url, { headers: { Accept: "application/json" } });
              if (!res.ok) throw new Error(`Nominatim returned ${res.status}`);
              return (await res.json()) as never[];
            },
          );
        } catch {
          // Last try, from a different network entirely.
          const res = await fetch("/api/nearby", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              lat: nearbySubject.lat,
              lon: nearbySubject.lon,
              radiusM,
              ids: nearbyCats,
            }),
          });
          const data = (await res.json()) as { hits?: NearbyHit[]; note?: string };
          // A note means the lookup failed; an empty list is a real answer.
          if (data.note) throw new Error(data.note);
          hits = data.hits ?? [];
        }
      }
      setNearbyHits(hits);
    } catch (err) {
      setNearbyNote(
        err instanceof Error ? err.message : "Could not check the area just now.",
      );
      setNearbyHits(null);
    } finally {
      setNearbyBusy(false);
    }
  }, [nearbySubject, nearbyCats]);

  const toggleNearbyCat = useCallback((id: string) => {
    setNearbyHits(null);
    setNearbyNote(null);
    setNearbyCats((current) =>
      current.includes(id) ? current.filter((c) => c !== id) : [...current, id],
    );
  }, []);

  return (
    <>
      <header className="masthead">
        <h1>Quick Home Search</h1>
        <p>
          Every hotel, apartment, hostel and cottage around a UK postcode or landmark — then
          jump to the sites that sell them, dates already filled in.
        </p>
      </header>

      {!passcodeSet && (
        <p className="banner">
          No passcode is set. Anyone with the URL can search — set <code>APP_PASSCODE</code> in
          the deployment settings to lock it.
        </p>
      )}

      <form onSubmit={runSearch}>
        <LiquidSearch
          value={place}
          onChange={(next) => {
            setPlace(next);
            setPicked(null);
          }}
          onPick={pickFromSearch}
          busy={busy}
          towns={POPULAR_TOWNS}
          onTown={chooseTown}
        />

        <section className="trip" aria-labelledby="trip-heading">
          <div className="trip-head">
            <h2 id="trip-heading">Trip details</h2>
            <p className="field-hint">
              These set the dates and guests on the booking sites you jump to.
            </p>
          </div>

          <div className="trip-grid">
            <div className="field">
              <Label htmlFor="checkin">Check in</Label>
              <Input
                id="checkin"
                type="date"
                value={checkIn}
                min={isoIn(0)}
                onChange={(e) => setCheckIn(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <Label htmlFor="checkout">Check out</Label>
              <Input
                id="checkout"
                type="date"
                value={checkOut}
                min={checkIn}
                onChange={(e) => setCheckOut(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <Label htmlFor="adults">Adults</Label>
              <Select value={String(adults)} onValueChange={(next) => setAdults(Number(next))}>
                <SelectTrigger id="adults">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="field">
              <Label htmlFor="rooms">Rooms</Label>
              <Select value={String(rooms)} onValueChange={(next) => setRooms(Number(next))}>
                <SelectTrigger id="rooms">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="controls">
            <div className="chips" role="group" aria-label="Property types">
              {KINDS.map((kind) => {
                const on = kinds.includes(kind);
                return (
                  <Toggle
                    key={kind}
                    className="chip"
                    pressed={on}
                    onPressedChange={() =>
                      setKinds((current) =>
                        current.includes(kind)
                          ? current.filter((k) => k !== kind)
                          : [...current, kind],
                      )
                    }
                    title={KIND_DEFINITION[kind]}
                  >
                    {KIND_LABEL[kind]}
                  </Toggle>
                );
              })}
            </div>

            <div className="radius">
              <Label htmlFor="radius">Within</Label>
              <Slider
                id="radius"
                min={1}
                max={20}
                step={1}
                value={[radiusKm]}
                onValueChange={([next]) => setRadiusKm(next)}
                aria-label="Search radius in kilometres"
              />
              <strong>{radiusKm} km</strong>
            </div>
          </div>

          <Accordion type="single" collapsible className="type-defs">
            <AccordionItem value="types">
              <AccordionTrigger>What do these property types mean?</AccordionTrigger>
              <AccordionContent>
                <dl>
                  {KINDS.map((kind) => (
                    <Fragment key={kind}>
                      <dt>{KIND_LABEL[kind]}</dt>
                      <dd>{KIND_DEFINITION[kind]}</dd>
                    </Fragment>
                  ))}
                </dl>
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          {busy && stage && (
            <p className="field-hint" role="status" style={{ marginTop: 12 }}>
              {stage}
            </p>
          )}
        </section>
      </form>

      <CurrencyConverter
        rates={rates}
        rateDate={rateMeta.date}
        ecbCodes={rateMeta.ecb}
        otherUpdated={rateMeta.otherUpdated}
        activeCurrency={currency}
        onUseCurrency={setCurrency}
      />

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
                {radiusLabel(radiusKm)} radius · {nights} night{nights === 1 ? "" : "s"} ·{" "}
                {adults} adult{adults === 1 ? "" : "s"}
                {rooms > 1 ? ` · ${rooms} rooms` : ""}
              </span>
            </div>

            <p className="avail-note">
              <strong>Availability is confirmed on the booking site, not here.</strong> These are the
              operators&rsquo; published listings and rates, so a place can be free or full on your
              dates — every book link opens with your dates already in it, so it takes one tap to
              check. Only live price feeds can promise a result is bookable.
            </p>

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
                <Select value={sort} onValueChange={(next) => setSort(next as typeof sort)}>
                  <SelectTrigger aria-label="Sort results">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="distance">Nearest first</SelectItem>
                    <SelectItem value="price">Cheapest stay first</SelectItem>
                    <SelectItem value="rating">Best guest rating</SelectItem>
                    <SelectItem value="name">Name A–Z</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label>
                Show{" "}
                <Select
                  value={kindFilter}
                  onValueChange={(next) => setKindFilter(next as Kind | "all")}
                >
                  <SelectTrigger aria-label="Filter by property type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    {KINDS.map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {KIND_LABEL[kind]}s
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="price-range">
                Price{" "}
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="min"
                  value={priceMin}
                  onChange={(e) => setPriceMin(e.target.value)}
                  aria-label={`Lowest price for the whole stay, in ${currency}`}
                />
                <span aria-hidden>–</span>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="max"
                  value={priceMax}
                  onChange={(e) => setPriceMax(e.target.value)}
                  aria-label={`Highest price for the whole stay, in ${currency}`}
                />
                <span className="field-hint">{currency} per stay</span>
              </label>
              {priceFilterOn && (
                <Button
                  type="button"
                  className="btn-ghost filter-clear"
                  onClick={() => {
                    setPriceMin("");
                    setPriceMax("");
                  }}
                >
                  Clear price
                </Button>
              )}
              <label>
                Prices in{" "}
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger aria-label="Show prices in this currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="filter-check">
                <Checkbox
                  checked={onlyWithWebsite}
                  onCheckedChange={(checked) => setOnlyWithWebsite(checked === true)}
                />{" "}
                With a website listed
              </label>
            </div>

            {hiddenForPrice > 0 && (
              <p className="field-hint" style={{ marginBottom: 12 }}>
                {hiddenForPrice} result{hiddenForPrice === 1 ? "" : "s"} hidden by the price
                range — nothing is known about their price. Clear it to see them again.
              </p>
            )}

            {!pricesEnabled && (
              <p className="field-hint" style={{ marginBottom: 12 }}>
                Stay prices come from Redwood Stays&rsquo; own booking engine. Add a price-provider
                key and every other result gets live offers from the booking sites too.
              </p>
            )}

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
                        checkIn={checkIn}
                        checkOut={checkOut}
                        adults={adults}
                        onOpenGallery={(listing, i) => setGallery({ listing, index: i })}
                        onHover={() => setActiveId(item.id)}
                      />
                    );
                  }
                  const row = item.row;
                  return (
                    <Card
                      asChild
                      key={row.id}
                      className={`card${row.id === activeId ? " is-active" : ""}`}
                    >
                      <li
                        data-row={row.id}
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
                              {offer.total
                                ? ` · £${offer.total}`
                                : offer.perNight
                                  ? ` · £${offer.perNight}/night`
                                  : ""}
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
                            <a
                              className="link-pill"
                              href={`tel:${row.phone.replace(/\s/g, "")}`}
                            >
                              {row.phone}
                            </a>
                          )}
                        </div>

                        <Accordion type="single" collapsible className="facts">
                          <AccordionItem value="facts">
                            <AccordionTrigger>Everything we know</AccordionTrigger>
                            <AccordionContent>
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
                            </AccordionContent>
                          </AccordionItem>
                        </Accordion>
                      </div>
                      </li>
                    </Card>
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
            <NearbyPanel
              subject={nearbySubject?.label ?? "the searched area"}
              selected={nearbyCats}
              onToggle={toggleNearbyCat}
              hits={nearbyHits}
              busy={nearbyBusy}
              note={nearbyNote}
              radiusKm={NEARBY_RADIUS_KM}
              onRun={runNearby}
            />
          </aside>
        </div>
      )}

      {gallery && (
        <PhotoGallery
          photos={gallery.listing.photos.map((p) => bigGuestyImage(p))}
          thumbs={gallery.listing.photos}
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
        <span>
          Links open the site&rsquo;s own search with your dates applied. Room count is passed to
          Booking.com only — the others set it on their own page.
        </span>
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
