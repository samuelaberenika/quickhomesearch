import { test } from "node:test";
import assert from "node:assert/strict";
import { distanceKm, formatMiles } from "../lib/distance.ts";
import { PROVIDERS, PROVIDERS_BY_RATING, fallbackSearch, providerById } from "../lib/links.ts";
import { buildQuery, normalise } from "../lib/overpass.ts";
import { matchProperty } from "../lib/match.ts";
import { toSuggestions } from "../lib/suggest.ts";
import { osmTile } from "../lib/tiles.ts";
import {
  collectGuestyPhotos,
  guestyImage,
  listingIds,
  nearbyListings,
  parseGuestyPage,
  stayPricing,
  guestyImage,
  bigGuestyImage,
  type RedwoodListing,
} from "../lib/redwood.ts";
import { formatMoney, convert } from "../lib/money.ts";
import { viewboxFor } from "../lib/nominatim.ts";
import { NEARBY_CATEGORIES, buildNearbyQuery, nominatimNearbyUrl, parseNearby } from "../lib/nearby.ts";
import { fileName, fileMatchesProperty } from "../lib/commons.ts";

const hoe = { lat: 50.3648, lon: -4.1427 };

test("distance is sane", () => {
  const oneKmEast = { lat: 50.3648, lon: -4.1284 };
  assert.ok(Math.abs(distanceKm(hoe, oneKmEast) - 1) < 0.06);
  assert.equal(distanceKm(hoe, hoe), 0);
  assert.match(formatMiles(1), /0\.6 mi/);
});

test("each provider link matches its advertised prefill level", () => {
  const q = {
    place: "Plymouth Hoe",
    city: "Plymouth",
    checkIn: "2027-03-12",
    checkOut: "2027-03-15",
    adults: 2,
  };
  for (const p of PROVIDERS) {
    const url = p.build(q);
    assert.match(url, /^https:\/\//, `${p.id} must be https`);
    assert.ok(["dates", "place", "none"].includes(p.prefill), `${p.id} bad prefill`);
    assert.ok(p.trustpilot > 0, `${p.id} needs a Trustpilot score`);
    assert.ok(p.reviews.count > 0, `${p.id} needs a review count`);
    assert.match(
      p.reviews.url,
      /^https:\/\/uk\.trustpilot\.com\/review\//,
      `${p.id} needs a Trustpilot link to read the reviews`,
    );
    assert.match(decodeURIComponent(url).toLowerCase(), /plymouth/, `${p.id} lost the place: ${url}`);
    if (p.prefill === "dates") {
      assert.ok(url.includes("2027-03-12"), `${p.id} promised dates but dropped check-in`);
      // Sites that take arrival + nights imply the out-date rather than carrying it.
      assert.ok(
        url.includes("2027-03-15") || /[?&](nights|duration)=3\b/.test(url),
        `${p.id} lost the length of stay: ${url}`,
      );
    }
  }
});

test("city-page providers search by town, not the raw query", () => {
  const q = {
    place: "Plymouth Hoe, PL1 2PA",
    city: "Plymouth",
    checkIn: "2027-03-12",
    checkOut: "2027-03-15",
    adults: 2,
  };
  for (const id of ["hometogo", "agoda", "homestay", "whimstay"]) {
    const url = providerById(id)!.build(q).toLowerCase();
    assert.match(url, /plymouth/, `${id} lost the town`);
    assert.ok(!url.includes("pl1"), `${id} leaked the postcode into the slug: ${url}`);
  }
});

test("every provider carries a review note, and reviews sort best-first", () => {
  for (const p of PROVIDERS) {
    assert.ok(p.note.trim().length > 30, `${p.id} needs a written review note`);
  }
  const sorted = PROVIDERS_BY_RATING.map((p) => p.trustpilot);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => b - a), "reviews render best-rated first");
  assert.equal(PROVIDERS_BY_RATING.length, PROVIDERS.length, "no provider is dropped from reviews");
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

test("map tile maths lands on real tiles", () => {
  assert.equal(
    osmTile(0, 0, 1),
    "https://tile.openstreetmap.org/1/1/1.png",
    "the null island at zoom 1 is the bottom-right of four tiles",
  );
  const hoe = osmTile(50.3648, -4.1427, 16);
  assert.match(hoe, /^https:\/\/tile\.openstreetmap\.org\/16\/\d+\/\d+\.png$/);
  const [x, y] = hoe.match(/16\/(\d+)\/(\d+)/)!.slice(1).map(Number);
  assert.ok(x > 0 && x < 65536 && y > 0 && y < 65536, "tile must be inside the grid");
  // a kilometre away must be a different tile at this zoom
  assert.notEqual(osmTile(50.3738, -4.1427, 16), hoe);
});

/** A page whose flight payload carries one listing, in the shape the engine serves. */
function guestyPage(listing: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const body = JSON.stringify({
    listing,
    terms: { minNights: 2, maxNights: 365 },
    reviews: { avg: 9.3, total: 12 },
    ...extra,
  }).replace(/&/g, "\\u0026");
  return `<html><body><script>self.__next_f.push([1,${JSON.stringify(body)}])</script></body></html>`;
}

const GUESTY_ID = "6584497d02bf7200117270b8";

const RAW_LISTING = {
  _id: GUESTY_ID,
  title: "Huge House, Contractors & Families",
  accommodates: 11,
  bedrooms: 4,
  bathrooms: 2,
  beds: 6,
  address: {
    full: "Cove Road, GU14 0HG Farnborough, United Kingdom",
    street: "Cove Road",
    city: "Farnborough",
    zipcode: "GU14 0HG",
    lat: 51.29302,
    lng: -0.77171,
  },
  prices: {
    currency: "GBP",
    basePrice: 300,
    weeklyPriceFactor: 0.9,
    monthlyPriceFactor: 0.85,
    cleaningFee: 119,
    securityDepositFee: 300,
    extraPersonFee: 15,
    guestsIncludedInRegularFee: 4,
    basePriceUSD: 407.18,
  },
  pictures: [{ original: "https://assets.guesty.com/image/upload/v1/production/acct/one.jpg" }],
};

test("an engine page parses into a listing with prices, reviews and coordinates", () => {
  const listing = parseGuestyPage(guestyPage(RAW_LISTING), GUESTY_ID);
  assert.ok(listing, "the page's own listing is found in the payload");
  assert.equal(listing.name, "Huge House, Contractors & Families", "\\u0026 comes back as &");
  assert.equal(listing.town, "Farnborough");
  assert.equal(listing.street, "Cove Road");
  assert.equal(listing.postcode, "GU14 0HG");
  assert.equal(listing.lat, 51.29302);
  assert.equal(listing.sleeps, 11);
  assert.equal(listing.minNights, 2);
  assert.equal(listing.price?.perNight, 300);
  assert.equal(listing.price?.deposit, 300);
  assert.deepEqual(listing.reviews, { avg: 9.3, total: 12 });
  assert.equal(listing.photos.length, 1);
  assert.match(listing.url, /guestybookings\.com\/en\/properties\//);
});

test("a page that is not this listing's own yields nothing for it", () => {
  assert.equal(parseGuestyPage(guestyPage(RAW_LISTING), "0".repeat(24)), undefined);
});

test("listing ids come from the engine sitemap, de-duplicated", () => {
  const xml = `<urlset>
    <url><loc>https://redwoodstays.guestybookings.com/en/properties/658447b102bf720011722602</loc></url>
    <url><loc>https://redwoodstays.guestybookings.com/en/properties/6584492602bf720011726262</loc></url>
    <url><loc>https://redwoodstays.guestybookings.com/en/properties/658447b102bf720011722602</loc></url>
  </urlset>`;
  assert.deepEqual(listingIds(xml), [
    "658447b102bf720011722602",
    "6584492602bf720011726262",
  ]);
});

test("Guestsy photos are requested at card size", () => {
  const url = "https://assets.guesty.com/image/upload/v1773/production/acct/room.jpg";
  assert.equal(
    guestyImage(url),
    "https://assets.guesty.com/image/upload/c_fill,w_480,h_360,q_70/v1773/production/acct/room.jpg",
  );
  const photos = collectGuestyPhotos([{ original: url }, "not-a-url", { large: url }]);
  assert.equal(photos.length, 2, "only real https image URLs survive");
  assert.ok(photos[0].includes("c_fill,w_480,h_360"));
});

test("stay pricing applies the long-stay discount and adds the cleaning fee", () => {
  const price = {
    currency: "GBP",
    perNight: 300,
    weeklyFactor: 0.9,
    monthlyFactor: 0.85,
    cleaning: 119,
    deposit: 300,
    extraPerson: 15,
    guestsIncluded: 4,
  };

  const short = stayPricing(price, 3, 2);
  assert.equal(short.nightly, 300, "under a week the nightly rate stands");
  assert.equal(short.total, 300 * 3 + 119);
  assert.equal(short.deposit, 300, "the deposit is shown, not folded into the total");
  assert.equal(short.extraGuests, 0);
  assert.equal(short.discounted, false);

  const week = stayPricing(price, 7, 2);
  assert.equal(week.nightly, 270, "seven nights take the weekly discount");
  assert.equal(week.discounted, true);
  assert.equal(week.perWeek, Math.round(300 * 7 * 0.9));

  const crowd = stayPricing(price, 3, 6);
  assert.equal(crowd.extraGuests, 2 * 15 * 3, "two guests over the included four");
});

test("money converts, and falls back to sterling rather than invent one", () => {
  assert.equal(formatMoney(100, "GBP", {}), "£100");
  assert.equal(formatMoney(100, "USD", { USD: 1.25 }), "US$125");
  assert.equal(formatMoney(100, "USD", {}), "£100", "no rate, no invented number");
});

test("only the apartments inside the searched area become results", () => {
  const at = (id: string, lat?: number, lng?: number): RedwoodListing => ({
    id,
    name: id,
    url: `https://redwoodstays.guestybookings.com/en/properties/${id}`,
    photos: [],
    lat,
    lng,
  });

  const farnborough = { lat: 51.2936, lon: -0.7715 };
  const list = [
    at("near", 51.29302, -0.77171),
    at("further", 51.2747, -0.7493),
    at("plymouth", 50.3755, -4.1427), // the other end of the country
    at("nocoords"), // not placed — never a result
  ];

  const fiveK = nearbyListings(list, farnborough, 5);
  assert.deepEqual(
    fiveK.map((r) => r.listing.id),
    ["near", "further"],
    "only the local ones, nearest first",
  );
  assert.ok(fiveK[0].distanceKm < 0.2, "the closest is essentially the centre");
  assert.equal(nearbyListings(list, farnborough, 10).length, 2, "Plymouth never joins a 10 km search");
  assert.equal(nearbyListings(list, farnborough, 300).length, 3, "a huge radius does reach it");
});

test("the fallback's viewbox wraps the radius", () => {
  const box = viewboxFor(51.2936, -0.7715, 4000).split(",").map(Number);
  const [west, north, east, south] = box;
  assert.ok(west < -0.7715 && east > -0.7715, "longitude spans the centre");
  assert.ok(north > 51.2936 && south < 51.2936, "latitude spans the centre");
  // 4 km each way: about 0.036 degrees of latitude
  assert.ok(Math.abs(north - 51.2936 - 0.036) < 0.002, `north edge is ~4 km out, got ${north}`);
  assert.ok(east - west > 0.09, "at this latitude a degree of longitude is narrower");
});

test("the nearby lookup asks for every category in one request", () => {
  const cats = NEARBY_CATEGORIES.filter((c) => ["rail", "fuel", "town_centre"].includes(c.id));
  const query = buildNearbyQuery(51.2936, -0.7715, 3000, cats);
  assert.equal((query.match(/\[out:json\]/g) || []).length, 1, "one request header");
  assert.equal((query.match(/out center/g) || []).length, 1, "one output clause");
  assert.ok(query.includes('["railway"~"^(station|halt)$"]'), "rail includes halts");
  assert.ok(query.includes('["amenity"="fuel"]'), "a single value stays an equality");
  assert.ok(query.includes('["place"~"^(town|city|village|suburb)$"]'), "place is an alternation");
  assert.ok(query.includes("(around:3000,51.293600,-0.771500)"), "around the point");
});

test("only the nearest of each category survives", () => {
  const cats = NEARBY_CATEGORIES.filter((c) => ["rail", "supermarket"].includes(c.id));
  const elements = [
    { lat: 51.3, lon: -0.77, tags: { railway: "station", name: "Far station" } },
    { lat: 51.2936, lon: -0.7715, tags: { railway: "station", name: "Near station" } },
    { lat: 51.295, lon: -0.772, tags: { shop: "supermarket", name: "Tesco" } },
    { lat: 51.31, lon: -0.78, tags: { shop: "convenience", name: "Not a supermarket" } },
  ];
  const hits = parseNearby(elements, 51.2936, -0.7715, cats);
  assert.equal(hits.length, 2, "one row per category, the convenience shop is not one");
  assert.equal(hits[0].categoryId, "rail", "nearest first");
  assert.equal(hits[0].name, "Near station", "the nearer of two stations wins");
  assert.ok(hits[0].distanceKm < 0.01);
  assert.equal(hits.find((h) => h.categoryId === "supermarket")?.name, "Tesco");
});

test("the Nominatim fallback is a bounded category search", () => {
  const rail = NEARBY_CATEGORIES.find((c) => c.id === "rail")!;
  const url = new URL(nominatimNearbyUrl(rail, "station", 51.2936, -0.7715, 3000));
  assert.equal(url.searchParams.get("q"), "[railway=station]", "category form");
  assert.equal(url.searchParams.get("bounded"), "1", "bounded to the box");
  assert.equal(url.searchParams.get("format"), "jsonv2");
  assert.ok(url.searchParams.get("viewbox")?.startsWith("-0."), "a box around the point");

  // The usual UK case is a town, and "town" is listed first so that is one request.
  const town = NEARBY_CATEGORIES.find((c) => c.id === "town_centre")!;
  assert.equal(town.values[0], "town", "most likely value first");
});

test("the gallery photo replaces the card transform instead of chaining onto it", () => {
  const original = "https://assets.guesty.com/image/upload/v123/abc.jpg";
  const card = guestyImage(original, 480, 360);
  assert.equal(
    card,
    "https://assets.guesty.com/image/upload/c_fill,w_480,h_360,q_70/v123/abc.jpg",
  );
  const big = bigGuestyImage(card);
  assert.equal(
    big,
    "https://assets.guesty.com/image/upload/c_limit,w_1600,q_82/v123/abc.jpg",
    "one transform, the big one — chaining would still serve a card-sized file",
  );
  assert.ok(!big.includes("c_fill"), "the card transform is gone, not doubled");
  assert.equal(bigGuestyImage(original), big, "works on an untransformed URL too");
});

test("converting between two non-sterling currencies goes through sterling", () => {
  const rates = { USD: 1.25, EUR: 0.85 }; // units per 1 GBP
  // 100 USD = 80 GBP = 68 EUR
  const value = convert(100, "USD", "EUR", rates);
  assert.ok(value !== null);
  assert.ok(Math.abs(value - 68) < 1e-6, `expected 68, got ${value}`);
  assert.equal(convert(1, "USD", "EUR", {}), null, "no rate, no invented number");
});

test("Commons file names are normalised", () => {
  assert.equal(fileName("File:Duke of Cornwall Hotel 3a.jpg"), "Duke_of_Cornwall_Hotel_3a.jpg");
  assert.equal(fileName("File:Already_Underscored.jpg"), "Already_Underscored.jpg");
  assert.equal(fileName(undefined), undefined);
});

test("only a photo that names the property is accepted", () => {
  const cases: Array<[string, string, boolean]> = [
    ["Duke of Cornwall Hotel - geograph.org.uk - 5340276.jpg", "Duke of Cornwall", true],
    ["New Continental - geograph.org.uk - 5205701.jpg", "New Continental", true],
    ["Premier Inn - geograph.org.uk - 5457810.jpg", "Premier Inn", true],
    // real near-misses from the Plymouth run
    ["Plymouth Citybus 433 X501EGK (50628998251).jpg", "Plymouth Central", false],
    ["Grand Hotel apartments - geograph.org.uk - 4658971.jpg", "Grosvenor Hotel", false],
    ["Former Palace Theatre, Union Street, Plymouth, Devon.jpg", "Plymouth Backpackers", false],
    ["Premier Inn, Sutton Harbour - geograph.org.uk - 5309.jpg", "Premier Inn Lockyers Quay", false],
  ];
  for (const [file, name, expected] of cases) {
    assert.equal(fileMatchesProperty(file, name), expected, `${name} vs ${file}`);
  }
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
