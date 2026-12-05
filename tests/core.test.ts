import { test } from "node:test";
import assert from "node:assert/strict";
import { distanceKm, formatMiles } from "../lib/distance.ts";
import { PROVIDERS, fallbackSearch } from "../lib/links.ts";
import { buildQuery, normalise } from "../lib/overpass.ts";
import { matchProperty } from "../lib/match.ts";
import { toSuggestions } from "../lib/suggest.ts";

const hoe = { lat: 50.3648, lon: -4.1427 };

test("distance is sane", () => {
  const oneKmEast = { lat: 50.3648, lon: -4.1284 };
  assert.ok(Math.abs(distanceKm(hoe, oneKmEast) - 1) < 0.06);
  assert.equal(distanceKm(hoe, hoe), 0);
  assert.match(formatMiles(1), /0\.6 mi/);
});

test("each provider link matches its advertised prefill level", () => {
  const q = { place: "Plymouth Hoe", checkIn: "2027-03-12", checkOut: "2027-03-15", adults: 2 };
  for (const p of PROVIDERS) {
    const url = p.build(q);
    assert.match(url, /^https:\/\//, `${p.id} must be https`);
    assert.ok(["dates", "place", "none"].includes(p.prefill), `${p.id} bad prefill`);
    assert.ok(p.trustpilot > 0, `${p.id} needs a Trustpilot score`);
    assert.ok(
      decodeURIComponent(url).includes("Plymouth Hoe"),
      `${p.id} lost the place: ${url}`,
    );
    if (p.prefill !== "none") {
      assert.ok(url.includes("2027-03-12"), `${p.id} promised dates but dropped check-in`);
    }
    if (p.prefill === "dates") {
      // Sites that take arrival + nights imply the out-date rather than carrying it.
      assert.ok(
        url.includes("2027-03-15") || /[?&](nights|duration)=3\b/.test(url),
        `${p.id} lost the length of stay: ${url}`,
      );
    }
  }
});

test("fallback search never returns a broken URL", () => {
  for (const p of PROVIDERS) assert.match(fallbackSearch(p.id, "Exeter"), /^https:\/\//);
});

test("query asks for property types as alternatives, never as impossible ANDs", () => {
  const many = buildQuery(50.36, -4.14, 5000, ["hotel", "apartment", "hostel", "guest_house", "chalet"]);
  assert.equal((many.match(/\["tourism"/g) ?? []).length, 1, many);
  assert.match(many, /\["tourism"~"\^\(hotel\|apartment\|hostel\|guest_house\|chalet\)\$"\]/);
  assert.match(many, /\(around:5000,50\.360000,-4\.140000\)/);

  const one = buildQuery(50.36, -4.14, 2000, ["hotel"]);
  assert.match(one, /\["tourism"="hotel"\]/);
});

test("normalise drops noise and de-duplicates buildings", () => {
  const rows = normalise([
    {
      type: "node",
      id: 1,
      lat: 50.36,
      lon: -4.14,
      tags: { tourism: "hotel", name: "Duke of Cornwall Hotel", stars: "3" },
    },
    {
      type: "way",
      id: 2,
      center: { lat: 50.3601, lon: -4.1401 },
      tags: {
        tourism: "hotel",
        name: "Duke of Cornwall Hotel",
        "addr:street": "Millbay Road",
        "addr:postcode": "PL1 3LG",
        website: "dukeofcornwall.co.uk",
      },
    },
    { type: "node", id: 3, lat: 50.36, lon: -4.14, tags: { tourism: "hotel" } },
    { type: "node", id: 4, lat: 50.36, lon: -4.14, tags: { tourism: "campsite", name: "Nice Site" } },
    { type: "node", id: 5, lat: 50.37, lon: -4.15, tags: { tourism: "guest_house", name: "Rainbow Lodge" } },
  ]);

  assert.equal(rows.length, 2);
  const duke = rows.find((r) => r.name.startsWith("Duke"))!;
  assert.equal(duke.address, "Millbay Road, PL1 3LG");
  assert.equal(duke.website, "https://dukeofcornwall.co.uk");
  assert.equal(duke.stars, 3);
});

test("suggestions become short labels with a detail line, UK only", () => {
  const features = [
    {
      geometry: { coordinates: [-4.1416, 50.3658] as [number, number] },
      properties: {
        osm_id: 1,
        osm_type: "N",
        name: "Plymouth Hoe",
        city: "Plymouth",
        county: "Plymouth",
        country: "United Kingdom",
        countrycode: "GB",
        osm_value: "park",
      },
    },
    {
      geometry: { coordinates: [-4.1416, 50.3658] as [number, number] },
      properties: { name: "Plymouth Hoe", city: "Plymouth", countrycode: "GB" },
    },
    {
      geometry: { coordinates: [8.54, 47.37] as [number, number] },
      properties: { name: "Zurich", city: "Zurich", countrycode: "CH" },
    },
    {
      geometry: { coordinates: [-4.14, 50.37] as [number, number] },
      properties: { city: "Nameless Place", countrycode: "GB" },
    },
  ];
  const out = toSuggestions(features);
  assert.equal(out.length, 1, "duplicates, non-UK rows and nameless rows all go");
  assert.equal(out[0].short, "Plymouth Hoe");
  assert.equal(out[0].detail, "Plymouth, United Kingdom", "the county is not repeated");
  assert.equal(out[0].lat, 50.3658);
  assert.equal(out[0].lon, -4.1416);
});

test("price matching prefers a name hit and rejects a distant stranger", () => {
  const priced = [
    {
      name: "Duke of Cornwall Hotel",
      lat: 50.3601,
      lon: -4.1401,
      offers: [{ source: "Booking.com", link: "https://example.com", total: 240 }],
      bestTotal: 240,
    },
    {
      name: "Random Hotel",
      lat: 51.5,
      lon: -0.1,
      offers: [{ source: "Expedia", link: "https://example.com/2", total: 99 }],
      bestTotal: 99,
    },
  ];
  assert.equal(matchProperty({ name: "Duke of Cornwall", lat: 50.36, lon: -4.14 }, priced)?.name,
    "Duke of Cornwall Hotel");
  assert.equal(matchProperty({ name: "Smeaton's Tower", lat: 50.36, lon: -4.14 }, priced), undefined);
});
