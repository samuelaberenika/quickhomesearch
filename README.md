<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/header/dots.svg?title=Quick%20Home%20Search&subtitle=Find%20UK%20accommodation%2C%20then%20open%20the%20site%20that%20sells%20it&mode=dark">
  <img alt="Quick Home Search — find UK accommodation, then open the site that sells it" src="https://shieldcn.dev/header/dots.svg?title=Quick%20Home%20Search&subtitle=Find%20UK%20accommodation%2C%20then%20open%20the%20site%20that%20sells%20it&mode=light">
</picture>

**Search UK accommodation around any town, postcode or landmark — then open the booking
site that sells it, with your dates already filled in where the site accepts them.**

A private, self-hostable finder. It reads public data, hands you the link, and never
pretends to know more than it does.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/next.js-16.svg?variant=branded&logo=nextdotjs&mode=dark">
  <img alt="Next.js 16" src="https://shieldcn.dev/badge/next.js-16.svg?variant=branded&logo=nextdotjs&mode=light" height="24">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/typescript-5.svg?variant=branded&logo=typescript&mode=dark">
  <img alt="TypeScript 5" src="https://shieldcn.dev/badge/typescript-5.svg?variant=branded&logo=typescript&mode=light" height="24">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/tests-25%20passing.svg?variant=secondary&logo=nodedotjs&mode=dark">
  <img alt="25 tests passing" src="https://shieldcn.dev/badge/tests-25%20passing.svg?variant=secondary&logo=nodedotjs&mode=light" height="24">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/data-openstreetmap.svg?variant=secondary&logo=openstreetmap&mode=dark">
  <img alt="Data: OpenStreetMap" src="https://shieldcn.dev/badge/data-openstreetmap.svg?variant=secondary&logo=openstreetmap&mode=light" height="24">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/api%20keys-none.svg?variant=secondary&mode=dark">
  <img alt="No API keys required" src="https://shieldcn.dev/badge/api%20keys-none.svg?variant=secondary&mode=light" height="24">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/license-MIT.svg?variant=secondary&logo=opensourceinitiative&mode=dark">
  <img alt="MIT licence" src="https://shieldcn.dev/badge/license-MIT.svg?variant=secondary&logo=opensourceinitiative&mode=light" height="24">
</picture>

![The search page — one search box, trip details, results beside a map](docs/screenshot-search.jpg)

## Contents

- [What it does](#what-it-does)
- [Running it](#running-it) · [Environment](#environment)
- [Honesty](#honesty) — what this tool does **not** claim
- [The listing card](#the-listing-card)
- [How it works](#how-it-works) — sources, fallbacks, and why
- [Design](#design) — liquid glass, and a generated colour palette
- [Link honesty](#link-honesty) — what each booking site actually honours
- [Photos](#where-the-photos-come-from)
- [Prices](#prices) · [Tests](#tests) · [Attribution](#attribution)

## What it does

- **Finds the places in an area** — hotels, apartments, hostels, guest houses and
  chalets — from OpenStreetMap, with distance, address, phone and the property's own
  website where OSM has them. No API key, no cost.
- **Suggests as you type, from the first letter.** Type `L` and London, Leeds, Leicester,
  Liverpool appear. Picking one also tells the booking links which town to search, which
  four of the sites need.
- **One search box.** A single glass bar is the site's only input; trip details (dates,
  adults, rooms, type, radius) sit under it, and filters (sort, type, price range,
  currency) apply afterwards without searching again.
- **Cards that answer the questions in order** — what it is, who sells it, how it was
  rated, what the whole stay costs, what's included, then the button. Every money fact is
  colour-coded, and the same colour always means the same thing.
- **A map beside the list**, pins numbered to match, and a **"How close is it to…"**
  lookup for the nearest station, shop, petrol station, town centre and more.
- **Big photos with real fullscreen**, a **price converter** over 32 currencies, and a
  **reviews section** with every booking site's Trustpilot score and count.
- **One tap to 13 booking sites** with the area — and the dates where the site honours
  them. No scraping, no booking, no reselling: just the links the sites' own share
  buttons produce.

## Running it

```bash
npm install
npm run dev            # http://localhost:3000
```

Production:

```bash
npm run build && npm start
```

Requires Node 20+. Nothing else — no database, no accounts, no external keys to start.

### Environment

Copy `.env.example` to `.env.local` and fill it in (never commit real values):

| Variable | Required | What it does |
|---|---|---|
| `APP_PASSCODE` | yes, when deployed | Passcode required before the app loads. Unset means **open to anyone with the URL** — the UI warns you when it is unset. |
| `AUTH_SECRET` | no | Signs the session cookie. Falls back to `APP_PASSCODE`. |
| `SEARCHAPI_KEY` | no | Turns on live prices. Without it the app says so and only the site links work. |

## Honesty

Most of this README is notes on what the data can and cannot support, because the hard
part of a tool like this is not the searching — it is not overstating the result.

- **Availability is not checked here.** Results carry the operators' *published* rates,
  not quotes, and the UI says so on every card. A place can be free or full on your dates.
  Every booking link opens with your dates in it, so confirming is one tap — but this app
  cannot promise a listing is bookable, and does not pretend to.
- **A wrong photo is worse than none.** Photos are accepted only from free sources, and
  only when the file name actually contains the property's name. Everything else gets a
  map tile of the exact spot.
- **Review scores are company-level.** They say what travellers think of the *booking
  site*, not of a particular property. No free source exists for per-property guest
  reviews without scraping the OTAs, so there isn't one here.
- **Dates are only claimed where they stick.** Sites that ignore a date parameter are
  labelled as ignoring it; see [Link honesty](#link-honesty).
- **No analytics, no accounts, no tracking.** The deployed instance is passcode-gated and
  the app stores nothing about you beyond your last search, in your own browser.

## The listing card

Every result — whichever source it came from — reads in the same order, which is the
order the questions come in:

![A listing card: photo, name, provider, rating, total price, colour-coded facts](docs/screenshot-card.jpg)

1. **The photo**, 300px wide and full height, with the photo count on it. Tap it for the
   gallery, press `F` for fullscreen.
2. **The name**, then who is selling it, its guest score and review count, and how far it
   is.
3. **The price — total first**: *£429 estimated total for 3 nights*, with the nightly rate
   and the week underneath as qualifiers rather than headlines.
4. **The small money facts, colour-coded**, because they are not alike:

   | Colour | Means |
   | --- | --- |
   | **Mint** | In your favour — a discount, free cancellation, "included" |
   | **Amber** | A **refundable deposit** — paid up front and returned after the stay |
   | **Azure** | A **cost already inside the total** (cleaning) — and neutral information |
   | **Coral** | An **extra**, on top of the total and not refundable |
   | **Violet** | **Where you are** — the selected card and map pin (nothing to do with money) |

5. **What's included** — sleeps, bedrooms, bathrooms, and the two facts people actually
   check before booking: cleaning included, deposit refunded.
6. **"Check your dates & book"** as the one filled button, with the gallery beside it.

Same colours, same meaning, every card — so the palette is worth learning once. Where a
price is unknown, the card says so plainly instead of showing an empty box.

## How it works

```
browser ──► Photon (type-ahead, CORS *)  ─┐
        ├─► Nominatim (the lookup behind   │
        │   free-typed text, CORS *)       ├─► list + map
        ├─► Overpass API (area search)   ─┤
        │   └─ fails? Nominatim's category │
        │      search, then /api/places    │
        └─────────────────────────────── -┘
                                          └─► /api/redwood ──► Redwood Stays' engine
                                          └─► /api/nearby  ──► Overpass or Nominatim
                                          └─► /api/rates   ──► ECB + a daily market feed
                                          └─► /api/prices  ──► price provider (server key)
```

**Two geocoders on purpose.** Photon does the type-ahead because it supports prefix
matching. Nominatim is a geocoder, not an autocompleter — asked for a half-typed name it
rated a house in another county first — so it does the authoritative single lookup when
you press Search. Both send `access-control-allow-origin: *`, so neither needs a server.

**OpenStreetMap calls run in the browser**, not on a server: those endpoints allow it, and
it keeps the app inside a free hosting tier's function limits.

**Overpass is tried in order** (`overpass-api.de`, `lz4.overpass-api.de`, `maps.mail.ru`,
`overpass.private.coffee`, `overpass.kumi.systems`) because the main server is often at
capacity. `overpass.osm.ch` is deliberately excluded: it holds only Swiss data and answers
"0 results" for the UK instead of failing, which reads as *nothing here*.

**When Overpass is down for everyone**, the search still works — it rate-limits and blocks
whole networks, so a bad day takes out every mirror for a visitor's browser *and* for our
server at once (seen: `406` from two mirrors, a `504` from a third, dead databases on two
more). The area search falls back, in order:

1. **Overpass, browser-side** — two mirrors, 7 s each. The richest data.
2. **Nominatim's category search** (`[tourism=hotel]` inside a bounded `viewbox`) — the
   same data through a steadier service, one paced request per category.
3. **`/api/places`** — the full mirror list again, from a different network.

The results header does not care which route won; it says "OpenStreetMap + Redwood Stays"
either way. The same three-step chain backs the "How close is it to…" lookup.

## Design

### Liquid glass

Dark **liquid glass** on `#242424`. Liquid Glass is Apple's material from iOS 26: it
refracts what sits behind it rather than just blurring it, and takes a specular highlight
along the lit edge. What is actually reproduced:

- **A real backdrop.** Fixed colour fields sit behind everything, so the glass has
  something to bend. Clear glass over a flat colour reads as plastic — the part most glass
  UI skips.
- **The specular rim.** A 1px inset highlight along the top edge where the light is, plus
  a dark inner edge underneath — the two together are what make a surface read as a curved
  material rather than a border.
- **A travelling sheen** across the big surfaces on hover, and thin low-tint borders.
- **Restraint.** Only the chrome that floats above the page is glass. Text sits on
  near-opaque surfaces, and map tiles are inverted (`invert(1) hue-rotate(180deg)`) so they
  belong to a dark interface.

### Colour

The palette is **generated, not hand-picked**. `tools/palette.py` (python3, no
dependencies) builds it in **OKLCH** from the graphite base and prints the contrast of
every value against the surface it sits on:

```bash
python3 tools/palette.py
```

- **Neutrals** are one graphite ramp built at the base's own hue with near-zero chroma, so
  nothing reads as a tinted grey. `--ink` lands at 12.65:1, `--ink-faint` at 4.27:1 — the
  floor for small text.
- **Semantics share a lightness and chroma** (L 0.845, C 0.130), so no colour shouts
  louder than another: only the *hue* carries meaning, and the hues sit at least 55° apart.
- **The price total is the brightest neutral, not a colour.** Size carries the headline,
  which leaves colour on the card free to mean something.
- **Violet exists for selection alone.** "Where you are" is a different statement from "in
  your favour", and on a card covered in mint facts the two must not be confused.

No component carries a hard-coded colour; everything reads a generated token.

### Styling mechanics

The look is hand-written CSS in `app/globals.css` — no framework — and **every control is a
shadcn component**: the passcode gate, the photo gallery, the price converter, the trip
details, both disclosures, the filters and the result cards all come from
`components/ui`. shadcn supplies the structure and the behaviour (Radix's focus handling,
keyboard support and aria wiring); `globals.css` paints it.

Two things make that work rather than fight:

- **`globals.css` is imported after `tailwind.css` and the two tie on specificity, so an
  app class wins over a utility.** (Tailwind's utilities come out unlayered in this build —
  there is no `@layer utilities` in the output — so it is plain source order, not layer
  priority, which is why the height reset at the top of `globals.css` has to sit *above*
  the component styles: below them it would override a deliberate fixed height.) Each
  component keeps the class name this app already used (`className="card"`, `"btn"`,
  `"flag flag-deposit"`) and the existing design carries straight over.
- **A bridge in `app/tailwind.css` maps shadcn's own token names onto the generated
  palette** (`--color-primary: var(--accent-deep)`, `--color-ring: var(--focus)`), so a
  shadcn component is painted by `tools/palette.py` without carrying a colour of its own.
  Mind the collision: shadcn's `accent` is a hover *surface*, not this app's brand accent,
  which is mapped to `primary`.

The one thing that does *not* carry over is height: shadcn pins its controls to `h-9`
(36px), and a class that sets no height cannot beat a utility that does. Without the reset
at the top of `globals.css`, every control in the app is silently 36px — including the
photo button, whose click target then stops covering the photo.

`app/tailwind.css` imports **theme and utilities only, never Preflight** — Preflight is a
global reset that would quietly rewrite the design. The three things shadcn actually leans
on (inherit the font, inherit the colour, drop the browser's button chrome) are added
scoped there instead.

`components/ui/card.tsx` gained `asChild`, because a result card is a list item and
without it the results list would have had to hold a `div`.

`components/ui/liquid-search.tsx` is the site's one search box — a plain, always-visible
input with the type-ahead as a solid panel under it. It replaced a command-palette overlay,
which was a modal that covered the results and whose animated placeholder could leave a
ghost line behind. There is no layout animation in the new one, so nothing can stick.

## Link honesty

Every link was opened in a real browser and checked. `prefill` in `lib/links.ts` records
what actually happens:

| Site | Behaviour |
|---|---|
| Airbnb, Vrbo, HomeToGo | **Dates applied** — each opened showing the arrival and departure. |
| Booking.com | Opens the right area search. It ignores `checkin`/`checkout` in the URL, so confirm the dates there. |
| Expedia | Area and dates in the URL. Its pages block datacentre IPs, so this is per its documentation, not confirmed from this host. |
| cottages.com, Hoseasons | Same platform (Awaze). Both parse nights and party size; the arrival date did not stick. |
| Plum Guide | Opens on the place; no date parameters, so set the dates there. |
| Agoda Homes | Opens the city page. Agoda's free-text search redirects to the homepage, so the city page is the reliable target. |
| Whimstay | Opens the city page. Mostly North American inventory — UK coverage is thinner than the rest. |
| Homestay.com | Opens the city page. Hosted stays (a room in someone's home, breakfast included). |
| Sykes Cottages, holidaycottages.co.uk | Strip query parameters — the plain search page is all they accept. |

**Town, not postcode.** Four sites put the place in the URL *path*, not a query string, so
they need a town (`Harrogate`), not `Harrogate Road, HG1 2AA`. Picking a suggestion from
the type-ahead carries the town through; a bare postcode will not resolve on those four.

The UI marks the links that do apply dates with **✓ dates** and says the rest open on the
right area. Nothing pretends to have filled in a date it has not.

## Where the photos come from

Free photos of a specific building are the scarce thing, not the facts. In a sample town
of 31 places:

| Source | Coverage | Notes |
|---|---|---|
| OpenStreetMap itself | 0 of 31 | Not one place carried an `image` tag. |
| Wikidata `P18` | 4 of 31 | Real photos, CC BY-SA or CC0. Only 7 places had a Wikidata link at all. |
| Wikimedia Commons, by proximity | +4 more | Accepted **only** when the file name contains the property's whole name. Proximity alone once returned a city bus for a hotel. |
| Redwood Stays | all 45 of their listings | From their CDN, credited and linked back. |
| Map tile | the rest | One OSM tile of the exact spot — free, always available, and obviously a map rather than pretending to be a photo. |

Credits are licence obligations, so every Wikimedia photo renders its licence and
photographer, linked to the file page.

**Image weight.** Their CDN serves full-size originals; cards request a small
`c_fill,w_480,h_360` transform and the gallery requests its own `c_limit,w_1600` — the
gallery *replaces* the card transform rather than chaining onto it, because chaining keeps
the first transform's file size and the photo stays card-sized at full screen. Thumbnail
strips use the small version, so 14 large files are never downloaded to draw 88px tiles.

## Prices

Prices are the one thing a free tier cannot do forever. Amadeus shut down its Self-Service
hotel APIs in July 2026, so the market is now trial credits:

| Provider | Free allowance | Notes |
|---|---|---|
| SearchApi (`google_hotels`) | 100 requests, no card | Implemented. Per-source offers — Booking, Expedia, the property's own site — with totals and free-cancellation flags. |
| StayingAPI | 300 credits / 90 days | A cross-OTA price call is 30 credits. |
| StayAPI | 50 requests | One-off. |

Wire another provider by implementing the `PriceSource` interface in `lib/prices.ts` and
returning it from `priceSource()`. Nothing else changes — the route, the matching and the
UI all work off `PriceResult`. Results are cached in memory for 10 minutes per search.

**Currency conversion** is separate and always on: ECB daily reference rates, plus a daily
mid-market feed for the currencies the ECB does not publish (the naira among them, which is
labelled as not being an ECB figure). The rate's own date is shown.

## Tests

```bash
npm test
```

25 checks on `node:test`, covering: distance maths, the Overpass query builder (property
types must be alternatives, never conditions on the same element — that bug returned zero
results), record de-duplication and merging, place suggestions, map tiles, the Guesty
parser and its image transforms, Commons photo name-matching, price matching, the
Nominatim fallback's query shape, the amenity lookup, currency conversion, and the
deep-link contract (every provider https, a valid prefill level, a Trustpilot score and
review link, the place kept, and the dates kept where the site promised them).

## Attribution

- Property data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors,
  ODbL. Geocoding and suggestions by [Nominatim](https://nominatim.org/) and
  [Photon](https://photon.komoot.io/), each under its own usage policy. Map tiles by
  OpenStreetMap; map rendering by [Leaflet](https://leafletjs.com/). Exchange rates by the
  European Central Bank and a daily market feed.
- This tool finds places and hands you the link. It does not scrape booking sites, does not
  book, and does not resell anyone's inventory — the deep links are the same URLs the
  sites' own share buttons produce.
- Prices, when enabled, are third-party search results. Treat them as indicative and
  confirm on the booking site.
- OSM coverage is good for named, established accommodation and thinner for small B&Bs and
  brand-new listings. The official sites, not this list, have the final word.

## Licence

MIT — see [LICENSE](LICENSE).
