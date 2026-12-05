# Quick Home Search

Search UK accommodation around a postcode, town or landmark, then open the booking
site that sells it — with your dates already in the search where the site allows it.

Built for one person to use from a phone. Open source, MIT licensed.

## What it does

- **Finds every place in the area** from OpenStreetMap: hotels, apartments, hostels,
  guest houses and chalets, with distance from your search point, address, phone and
  the property's own website when OSM has them. No API key, no cost.
- **Suggests places as you type** — "Plym" offers Plymouth, Plym Bridge, Plymtree…
  Arrow keys move, Enter picks, and picking skips the coordinate lookup. The list is
  restricted to the UK.
- **Shows them on a map** (Leaflet + OpenStreetMap tiles) beside the list, numbered
  to match.
- **One tap to each booking site** with the area — and the dates where the site
  accepts them (see *Link honesty* below).
- **Prices, optionally**: if you add a price-provider key, each place gets its live
  offers from several booking sources, cheapest total first.

## Running it

```bash
npm install
npm run dev          # http://localhost:3000
```

Production / deploy:

```bash
npm run build && npm start
```

### Environment

Copy `.env.example` to `.env.local` (never commit it):

| Variable | Required | What it does |
|---|---|---|
| `APP_PASSCODE` | yes, when deployed | Passcode required before the app loads. Unset means **open to anyone with the URL** — the UI warns you when it is unset. |
| `AUTH_SECRET` | no | Signing secret for the session cookie. Falls back to `APP_PASSCODE`. |
| `SEARCHAPI_KEY` | no | Turns on prices. Without it the app says so and only the site links work. |

## Prices

Prices are the one thing a free tier cannot do forever. Amadeus shut down its
Self-Service hotel APIs on 17 July 2026, so the market is now trial credits:

| Provider | Free allowance | Notes |
|---|---|---|
| SearchApi (`google_hotels`) | 100 requests, no card | Implemented. Returns per-source offers — Booking, Expedia, the property's own site — with total prices and free-cancellation flags. |
| StayingAPI | 300 credits / 90 days | A cross-OTA price call is 30 credits. |
| StayAPI | 50 requests | One-off. |

Wire another provider by implementing the `PriceSource` interface in
`lib/prices.ts` and returning it from `priceSource()`. Nothing else changes: the
route, the matching and the UI all work off `PriceResult`.

Results are cached in memory for 10 minutes per search so repeat views do not spend
credits.

## Link honesty

Every link was opened in a real browser and checked (4 Dec 2026). `prefill` in
`lib/links.ts` records what actually happens:

| Site | Behaviour |
|---|---|
| Airbnb | **Dates applied** — opened showing "25–28 Dec". |
| Expedia | Area + dates in the URL. Its pages block datacentre IPs, so the parameters are per its documentation, not confirmed from this host. |
| Booking.com | Opens the right area search (title confirms the place). It ignores `checkin`/`checkout` in the URL, so confirm the dates there. |
| cottages.com, Hoseasons | Same platform (Awaze). Both parse `nights` and party size; the arrival date did not stick. |
| Sykes Cottages | Strips query parameters — opens its plain search page. |
| holidaycottages.co.uk | Same, plain listing page. |

The UI marks links that do apply your dates with **✓ dates** and says the rest open
on the right area. Nothing here pretends to have filled in dates it has not.

## Tests

```bash
npm test
```

Six checks covering distance maths, the Overpass query builder (property types must
be alternatives, never conditions on the same element — that bug returned zero
results), record de-duplication and merging, and the deep-link contract.

## How it works

```
browser ──► Photon (type-ahead, CORS *)  ─┐
        ├─► Nominatim (the lookup behind   │
        │   free-typed text, CORS *)       ├─► list + map
        └─► Overpass API (area search)   ─┘
                                          └─► /api/prices ──► price provider (server key)
```

**Two geocoders on purpose.** Photon (komoot) does the type-ahead because it supports
prefix matching: "Plym" offers Plymouth. Nominatim is a geocoder, not an autocompleter —
asked for "Plymouth Ho" it ranked a house in Llantwit Major first, and it returns
nothing useful for partial words. Nominatim still does the authoritative single-place
lookup when you type a full place and press Search. Both send
`access-control-allow-origin: *`, so neither needs a server.

OpenStreetMap calls happen **in the browser**, not on a server: those endpoints
allow it, and it keeps the app inside Vercel's free function limits.

Overpass mirrors are tried in order (`overpass-api.de`, `lz4.overpass-api.de`,
`maps.mail.ru`) because the main server is often at capacity. `overpass.osm.ch` is
deliberately excluded — it holds only Swiss data and answers "0 results" for the UK
instead of failing, which reads as "nothing here".

## Attribution and limits

- Property data © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright).
  Geocoding and place suggestions by [Nominatim](https://nominatim.org/) and
  [Photon](https://photon.komoot.io/), each under its own usage policy.
- This tool finds places and hands you the link. It does not scrape booking sites,
  does not book, and does not resell anyone's inventory — deep links are the same
  URLs the sites' own share buttons produce.
- Prices, when enabled, are third-party search results. Treat them as indicative and
  confirm on the booking site.
- OSM coverage is good for named, established accommodation and thinner for small
  B&Bs and brand-new listings. Expect the official sites, not this list, to have the
  final word.

## Licence

MIT — see [LICENSE](LICENSE).
