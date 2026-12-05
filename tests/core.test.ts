import { test } from "node:test";
import assert from "node:assert/strict";
import { distanceKm, formatMiles } from "../lib/distance.ts";
import { PROVIDERS, PROVIDERS_BY_RATING, fallbackSearch, providerById } from "../lib/links.ts";
import { buildQuery, normalise } from "../lib/overpass.ts";
import { matchProperty } from "../lib/match.ts";
import { toSuggestions } from "../lib/suggest.ts";
import { osmTile } from "../lib/tiles.ts";
import {
  collectPhotos,
  downsizeWixImage,
  encodeImageUrl,
  parseRedwoodPage,
  propertySlugs,
} from "../lib/redwood.ts";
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

test("Redwood photos are de-duplicated by media id and the logo is dropped", () => {
  const html = `
    <img src="https://static.wixstatic.com/media/c64ba2_e494ef34c8f74428877ff4bfba082d9e~mv2.png/v1/crop/x_48,y_0,w_521,h_200/fill/w_162,h_62,al_c,q_90/logo.png">
    <img src="https://static.wixstatic.com/media/c64ba2_abc~mv2.png/v1/fill/w_500,h_400,al_c/room.png">
    <img src="https://static.wixstatic.com/media/c64ba2_abc~mv2.png/v1/fill/w_1200,h_900,al_c/room.png">
    <img src="https://static.wixstatic.com/media/c64ba2_def~mv2.jpg/v1/fill/w_900,h_600,al_c/lounge.jpg">
  `;
  const photos = collectPhotos(html);
  assert.equal(photos.length, 2, "one entry per image, logo excluded");
  assert.ok(photos[0].includes("w_480"), `requested a card-sized image: ${photos[0]}`);
});

test("a Redwood listing page parses into facts", () => {
  const html = `
    <html><head>
      <title>The Forbury</title>
      <meta property="og:image" content="https://static.wixstatic.com/media/c64ba2_hero~mv2.png/v1/fill/w_1280,h_900,al_c/hero.png">
    </head><body>
      <p>The Forbury Reading EXPLORE PROPERTY CHECK AVAILABILITY</p>
      <h2>About this property</h2>
      <p>Welcome to Redwood Stays. This 2nd-floor apartment can accommodate a maximum of 4 adults.</p>
      <h2>The Space</h2><p>Lounge, kitchen and two bedrooms.</p>
      <a href="https://book.guesty.com/forbury?checkin=2026-12-25">BOOK NOW</a>
    </body></html>`;
  const listing = parseRedwoodPage(html, "the-forbury");
  assert.equal(listing.name, "The Forbury");
  assert.equal(listing.town, "Reading");
  assert.equal(listing.sleeps, 4);
  assert.match(listing.bookingUrl ?? "", /guesty/);
  assert.match(listing.blurb ?? "", /maximum of 4 adults/);
  assert.ok(!(listing.blurb ?? "").includes("The Space"), "blurb stops at the next section");
  assert.equal(listing.url, "https://www.redwoodstays.com/properties/the-forbury");
});

test("sitemap slugs are read from the properties sitemap", () => {
  const xml = `<urlset>
    <url><loc>https://www.redwoodstays.com/properties/the-forbury</loc></url>
    <url><loc>https://www.redwoodstays.com/properties/camp-road</loc></url>
  </urlset>`;
  assert.deepEqual(propertySlugs(xml), ["the-forbury", "camp-road"]);
});

test("Redwood images are down-sized to card width", () => {
  const url =
    "https://static.wixstatic.com/media/c64ba2_a9d~mv2.png/v1/fill/w_1280,h_900,al_c/Homely%20Twin%20Beds.png";
  assert.equal(
    downsizeWixImage(url),
    "https://static.wixstatic.com/media/c64ba2_a9d~mv2.png/v1/fill/w_480,h_360,al_c/Homely%20Twin%20Beds.png",
  );
  // a crop segment describes the source window and must survive untouched
  const cropped =
    "https://static.wixstatic.com/media/c64ba2_x~mv2.png/v1/crop/x_48,y_0,w_521,h_200/fill/w_162,h_62,al_c,q_90/logo.png";
  const out = downsizeWixImage(cropped);
  assert.ok(out.includes("crop/x_48,y_0,w_521,h_200"), "crop window preserved");
  assert.ok(out.includes("w_480,h_360"), "output size rewritten");
});

test("image URLs are made browser-safe", () => {
  assert.equal(
    encodeImageUrl(
      "https://static.wixstatic.com/media/c64ba2_a9d~mv2.png/v1/fill/w_1280,h_900,al_c/2nd Bedroom Details.png",
    ),
    "https://static.wixstatic.com/media/c64ba2_a9d~mv2.png/v1/fill/w_1280,h_900,al_c/2nd%20Bedroom%20Details.png",
  );
  // already-encoded URLs are left alone
  const encoded = "https://upload.wikimedia.org/wikipedia/commons/thumb/4/49/Duke_3a.jpg/960px-Duke_3a.jpg";
  assert.equal(encodeImageUrl(encoded), encoded);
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
