# Quick Home Search

Search UK accommodation around a postcode, town or landmark, then open the booking
site that sells it — with your dates already in the search where the site allows it.

Built for one person to use from a phone. Open source, MIT licensed.

## What it does

- **Finds every place in the area** from OpenStreetMap: hotels, apartments, hostels,
  guest houses and chalets, with distance from your search point, address, phone and
  the property's own website when OSM has them. No API key, no cost.
- **Suggests places as you type — from the first letter.** Type "L" and London,
  Leeds, Leicester, Liverpool… appear; arrow keys move, Enter picks, and picking a
  suggestion also tells the booking links which town to search. The list is
  restricted to the UK.
- **Photos where a free licence exists.** Wikimedia Commons images that actually name
  the property, with the licence and photographer shown. Everything else gets a map
  tile of its exact spot rather than a photo we have no right to show.
- **Every fact we hold**, per place, one click away: the full OpenStreetMap tag set
  (brand, operator, address, phone, wifi and its fee, air conditioning, wheelchair
  access, rooms, stars, email, last survey date), plus the Wikidata description and
  links to both records.
- **Redwood Stays' apartments, as results** — their booking engine lists ~45 serviced
  apartments with real coordinates, so the ones inside your search radius appear in the
  results list and on the map. Each carries its own photos (open in place), its guest
  review score, and what a stay actually costs — nightly, the week, the whole stay and
  the refundable deposit — in the currency you pick.
- **Shows them on a map** (Leaflet + OpenStreetMap tiles) beside the list, numbered
  to match.
- **One tap to each of 13 booking sites** with the area — and the dates where the
  site accepts them (see *Link honesty* below): Airbnb, Vrbo, Booking.com, Expedia,
  HomeToGo, Plum Guide, Agoda Homes, Whimstay, Homestay.com, cottages.com, Hoseasons,
  Sykes and holidaycottages.co.uk. Every link carries the site's **Trustpilot score
  and review count**, one tap from the reviews themselves.
- **A reviews section**: every platform's Trustpilot score, review count and a
  one-line summary of what travellers report about it, best rated first, each linked
  to the actual reviews.
- **One big search box**: the liquid-glass bar at the top is the site's only search
  input. It suggests places from the first letter — with coordinates, so picking a
  suggestion skips the geocode — and runs on Enter or the Search button.
  **⌘K / Ctrl+K** (or `/`) puts the cursor in it. Four popular towns sit underneath as
  one-tap chips.
- **Trip details before, filters after**: dates, adults, rooms, property type and
  radius are set before the search; after it you can sort by **nearest, cheapest stay,
  best guest rating or name**, filter by type and website, set a **price range for the
  whole stay**, and switch currency — all without searching again. Every property type
  carries a plain-English definition, for anyone who has not booked that kind of place
  before. A price range hides results whose price is unknown, and says how many.
- **Big photos, and fullscreen when you want them.** Every result shows a proper
  thumbnail; tapping it (or "See all photos") opens the gallery in the page, at up to
  1600px wide. Press **F**, the Fullscreen button, or double-click the photo to take it
  full screen — and where the browser refuses the Fullscreen API (it is blocked inside
  iframes, and older iOS Safari has no support), it fills the viewport with CSS instead.
- **A price converter.** Any amount, any two of the 32 currencies, on the site's own
  rates — with the rate's date shown, and one button to redisplay every price on the
  page in the currency you picked.
- **"How close is it to…"** under the map: pick the things you care about — train
  station, bus stop, supermarket, petrol station, town centre, pharmacy, school and
  more — and it reports the nearest of each, with its name and distance, for the
  result you are on (or the place you searched).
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

## Components and styling

The site's own look is hand-written CSS in `app/globals.css` — no framework. Tailwind
is installed only so shadcn-registry components can live in `components/ui`
(`cn()` in `lib/utils.ts`, `@/*` aliased to the project root in `tsconfig.json`).

`app/tailwind.css` imports **theme and utilities only — never Preflight.** Preflight is
a global reset; loading it would quietly rewrite the hand-written design. The trade-off
is that a registry component assuming Preflight shows browser default chrome, so such
components carry explicit resets (`border-0 bg-transparent p-0`) on their buttons and
inputs instead. If a component ever genuinely needs a reset, scope it to that component.

One cascade note: Tailwind utilities land in the `utilities` layer while `globals.css`
is unlayered, and **unlayered rules beat layered ones regardless of specificity** — so
app CSS wins ties against a utility class. Give a component an explicit style (or its
own utility set) where that matters.

`components/ui/liquid-search.tsx` is the site's one search box: a plain, always-visible
input in the page flow with the type-ahead list as a glass panel under it. It replaced
both the old "Where" field and the Apple Spotlight palette — the palette was a modal
overlay (it hid the results behind it) and its animated placeholder, driven by
framer-motion `layoutId` inside `AnimatePresence`, left a ghost line stuck under the
bar. There is no layout animation in the new one, so nothing can stick.

### The look

Dark **liquid glass** on `#242424`. Liquid Glass is Apple's material from iOS 26: it
refracts what sits behind it rather than just blurring it, picks up a specular
highlight along the lit edge, and takes its tint from what passes underneath. What is
actually reproduced:

- **A real backdrop.** Four fixed colour fields (mint, periwinkle, a warm orange and a
  violet) sit behind everything, so the glass has something to bend. Clear glass over a
  flat colour reads as plastic — this is the part most glass UI skips.
- **The specular rim.** A 1px inset highlight along the top edge (`inset 0 1px 0
  rgba(255,255,255,.2)`), where the light is, plus a dark inner edge underneath: the
  two together are what make a surface read as a curved material rather than a border.
- **A travelling sheen** across the big surfaces on hover, and thin low-tint borders.
- **Restraint.** Only the chrome that floats above the page is glass — the search bar,
  the panels, the cards. Text sits on near-opaque surfaces, and the map tiles are
  inverted (`invert(1) hue-rotate(180deg)`) so they belong to the dark interface.

### Colour

The palette is **generated, not hand-picked** — `tools/palette.py` (python3, no
dependencies) builds it in **OKLCH** from the graphite base and prints the contrast of
every value against the surface it will sit on.

- **Neutrals** are one graphite ramp built at the base's own hue (`#242424` is H=90) with
  near-zero chroma, so nothing reads as a tinted grey. `--ink` at 12.65:1 and
  `--ink-faint` at 4.27:1 — the floor for small text.
- **Semantics share a lightness and chroma** (L=0.845, C=0.130), so no colour shouts
  louder than another: only the hue carries meaning, and the hues sit at least 55° apart.
  Mint = in your favour · amber = money that comes back, and attention · azure = a fixed
  cost inside the total, and information · coral = charged on top · violet = where you are.
- **Violet is why the active card changed**: "where you are" is a different statement from
  "in your favour", and on a card covered in mint facts the two must not be confused. The
  selected card and the selected map pin are violet; the brand mint means positive.
- **The price total is the brightest neutral, not a colour.** Size and weight carry it,
  which leaves colour on the card free to mean something. (It used to be mint, which said
  "good news" about a number that is simply what you pay.)

Re-run `python3 tools/palette.py` to see the whole thing with its contrast ratios.

One cascade gotcha worth remembering: `backdrop-filter` **creates a stacking context**,
so the suggestion panel inside the bar was painted underneath the panel that followed
it. The hero carries `position: relative; z-index: 30` to lift the whole group.

## The listing card

Every result — Redwood's flats and the OpenStreetMap places alike — reads in the same
order, which is the order the questions come in:

1. **The photo**, 300px wide and full-height, with a photo count on it. Tap it for the
   gallery.
2. **The name**, then who is selling it (a provider badge), its guest score and review
   count, and how far it is.
3. **The price**, and the total comes first: *£429 total for 3 nights*, with the nightly
   rate and the week underneath as qualifiers.
4. **The small money facts, colour-coded**, because they are not alike:

   | Colour | Means |
   | --- | --- |
   | Amber | A **refundable deposit** — you pay it up front and it comes back |
   | Blue | A **fee already inside the total** (cleaning) |
   | Rose | An **extra**, on top of the total and not refundable |
   | Mint | Something in your favour — a discount, free cancellation, "included" |

5. **What's included** — sleeps, bedrooms, bathrooms, the self-catering note, and the
   green/amber tags repeating the two facts that matter most: cleaning included, deposit
   refunded.
6. **Book direct** as the one filled button, with the gallery link beside it.

The same colours mean the same thing on every card, so the palette is worth learning
once. Where a price is unknown — an OpenStreetMap place with no price provider
configured — the card says so plainly rather than showing an empty box.

## How close is it to…

Under the map, the amenity lookup answers "how far is the nearest station, shop, petrol
station, town centre…" for whichever result you are on, or for the searched place when
nothing is selected. It runs only when you press the button, over a 3 km radius, and
reports the **nearest** of each chosen category — one Overpass query unions every
category, so ticking ten of them still costs one request.

The radius is deliberately small: the nearest of each is the whole question, and in a
dense city the bus stops alone would fill any sensible result cap.

Same fallback order as the area search, for the same reason (Overpass rate-limits and
blocks whole networks, and is regularly down for the browser *and* for our server at
once): browser Overpass → **Nominatim's category search** (`[railway=station]` inside a
bounded box, one paced request per category) → `/api/nearby` from our own network. A
failure says so; an empty list means genuinely nothing within the radius, and the two
are never confused.

## Prices and the converter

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

Every link was opened in a real browser and checked (4–5 Dec 2026). `prefill` in
`lib/links.ts` records what actually happens:

| Site | Behaviour |
|---|---|
| Airbnb, Vrbo, HomeToGo | **Dates applied** — each opened showing our arrival and departure ("Fri 12 Mar – Mon 15 Mar"). |
| Booking.com | Opens the right area search (title confirms the place). It ignores `checkin`/`checkout` in the URL, so confirm the dates there. |
| Expedia | Area + dates in the URL. Its pages block datacentre IPs, so the parameters are per its documentation, not confirmed from this host. |
| cottages.com, Hoseasons | Same platform (Awaze). Both parse `nights` and party size; the arrival date did not stick. |
| Plum Guide | Opens on the place (`?location=`); no date parameters, so set the dates there. |
| Agoda Homes | Opens the city page (`/city/<town>-gb.html`). Agoda's free-text search redirects to the homepage, so the city page is the reliable target. |
| Whimstay | Opens the city page (`/vacation-rentals/<Town>`). Mostly North American inventory — UK coverage is thinner than the rest. |
| Homestay.com | Opens the city page (`/united-kingdom/<town>`). Hosted stays (room in a host's home, breakfast included), so a different, smaller choice. |
| Sykes Cottages, holidaycottages.co.uk | Strip query parameters — open the plain search page. |

**Town, not postcode.** HomeToGo, Agoda, Homestay and Whimstay put the place in the
URL path, not a query string, so they need a town ("Plymouth"), not "Plymouth Hoe,
PL1 2PA". Picking a suggestion from the type-ahead carries the town through; a bare
postcode will not resolve on those four.

**Reviews.** Each link wears the site's Trustpilot score and review count (read
5 Dec 2026), linking to the reviews themselves, and a **Booking-site reviews** section
lower down gives every platform its score, count and a one-line summary of what
travellers report (its Trustpilot reviews plus the guide and reader comments at
findingtheuniverse.com, summarised — never quoted). It is a signal about the *company*
you are about to book with — not reviews of a particular property.

The UI marks links that do apply your dates with **✓ dates** and says the rest open
on the right area. Nothing here pretends to have filled in dates it has not.

## Tests

```bash
npm test
```

Sixteen checks covering distance maths, the Overpass query builder (property types
must be alternatives, never conditions on the same element — that bug returned zero
results), record de-duplication and merging, place suggestions, map tiles, the
Redwood parser and its Wix image down-sizing, Commons photo name-matching, price
matching, and the deep-link contract (every provider https, a valid prefill level,
a Trustpilot score and review link, the place kept, and the dates kept where the
site promised them; the four city-page providers must search by town, not the raw
query).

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
                                          └─► /api/nearby  ──► Overpass (amenities) or Nominatim
                                          └─► /api/rates   ──► ECB + a daily market feed
                                          └─► /api/prices  ──► price provider (server key)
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
`maps.mail.ru`, `overpass.private.coffee`, `overpass.kumi.systems`) because the main
server is often at capacity. `overpass.osm.ch` is deliberately excluded — it holds
only Swiss data and answers "0 results" for the UK instead of failing, which reads as
"nothing here".

**When Overpass is down for everyone**, the search still works. Overpass rate-limits
and blocks whole networks, so a bad day takes out every mirror for a visitor's browser
*and* for our server at once (seen: 406 from two mirrors, a 504 from a third, dead
databases on two more). So the area search falls back, in order:

1. **Overpass, browser-side** — two mirrors, 7 s each. The richest data (the full tag set).
2. **Nominatim's category search** (`[tourism=hotel]` inside a bounded `viewbox`) — the
   same OpenStreetMap data through a different, steadier service. It arrives one
   category per request and Nominatim asks for at most one request per second, so five
   categories are five paced requests. Fewer tags than Overpass; `extratags=1` recovers
   website, phone and stars.
3. **`/api/places`** — the full mirror list again, from Vercel's network, which is a
   different one from either the browser's or this machine's.

The results header does not care which route won; it says "OpenStreetMap + Redwood
Stays" either way.

## Where the photos come from (and what they cost)

Free photos of a specific building are the scarce thing, not the facts:

| Source | Plymouth coverage | Notes |
|---|---|---|
| OpenStreetMap itself | 0 of 31 | Not one place carried an `image` tag. |
| Wikidata `P18` | 4 of 31 | Real photos, CC BY-SA or CC0. Only 7 places carry a Wikidata link at all. |
| Wikimedia Commons by proximity | +4 more | Accepted **only** when the file name contains the property's whole name. Proximity alone returned the street, once literally a bus ("Plymouth Citybus 433" for Plymouth Central). |
| Map tile | the rest | One OSM tile of the exact spot. Free, always available, obviously a map rather than pretending to be a photo. |
| Redwood Stays | 45 of 45 own listings | Their photos, from their CDN, credited and linked back. Ask them before reusing. |

Credits are licence obligations, so every Wikimedia photo renders its licence and
photographer, linked to the file page.

**Image weight:** Wix serves 1280px PNGs — 2.4 MB each, so 23 Redwood cards were
~55 MB. The app rewrites each URL to `w_480,h_360,q_80` (360 KB, ~6.7× lighter) and
leaves `crop` steps alone, since those describe the source window, not the output.

## Redwood Stays

Sourced from their **booking engine** (`redwoodstays.guestybookings.com`, Guesty-hosted,
`robots.txt` allows everything) rather than the Wix marketing site — the engine is where
the real data is. Their engine sitemap lists the apartments; each page is parsed
server-side (cached six hours, three at a time) for:

- **Coordinates, street, town and postcode**, so a Redwood apartment is a result like
  any other: filtered to your radius, sorted by distance, pinned on the map.
- **Prices**: nightly rate, the weekly and monthly discount factors, the cleaning fee,
  the extra-person fee and the **refundable security deposit** (usually £200–£300).
  The card shows the nightly rate, the week, the total for your dates and the deposit
  separately — the deposit is never folded into the total.
- **The review score** each listing carries, out of 10, with its review count.
- **Photos** from their CDN, down-sized to card width, viewable in place.

Honest limits:

- The engine serves 45 apartments across **Farnborough, Aldershot, Camberley,
  Basingstoke and Alton**. They are a Hampshire/Berkshire operator, so a Plymouth search
  correctly returns none of them — that is the point of folding them into the results.
- Prices are the operator's own published rates, not a quote: a live availability check
  can differ. The engine is fetched, never written to.
- Their photos remain their property, shown credited and linked back. Ask them before
  reusing them anywhere else.
- Review scores are the aggregate the engine publishes; individual review text is not in
  the page payload, so the app shows the score and count rather than inventing quotes.

The engine API (`app.guesty.com/api/pm-websites-backend/...`) would be cleaner, but it
demands a spoofed `Origin` header, so the app reads the public pages instead.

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
