# activity_recap

A web page that takes your **Garmin activity export** (two or three years work
best), analyses it and **compares your years**: running totals through the year,
distance and time by sport, month by month, highlights and a side-by-side table.

It's a static React site with no backend. Files are read in the browser tab and
**kept in memory only**: nothing is uploaded or saved, and reloading the page
clears everything.

## What you get

Four views, switched with the pills at the top, in Slovak, Czech or English (the
browser's language decides at first; the menu at the top right changes it). A
sport filter and a measure (distance, time or number of activities) apply to
all but the poster.

**Dashboard**, one year at a time (or all time), picked from the year strip:

- A greeting line that sums up the year so far
- **Year ring**: every day you trained as a spoke around the year, its length
  showing the time trained and its colour the main sport. Hover or tap a spoke
  to read that day. Underneath, a *consistency* card shows the share of active
  days and the last 12 weeks as dots.
- **Insight card**: one or two plain sentences computed from your numbers,
  e.g. "You're 105 km ahead of this point in 2025. Running is up 18%."
- **Metric cards** for distance, time, activities, elevation and active days,
  each with the change from last year and a small chart (monthly trend,
  fortnightly hours, active weeks, favourite weekdays). The ↗ button opens
  the year comparison for that measure.
- **Sports panel**: a card per sport (or per activity type when one sport is
  selected) with its total, the change from last year and its share of your
  time, plus a weekly-rhythm gauge (activities per week vs last year)
- Month-by-month stacked chart (with a table view) and highlights: longest
  run, ride, swim and hike, biggest climb, most active month, favourite weekday

**Year story**: the "Play your 2026 story" button on the Dashboard opens a
Wrapped-style, tap-through story of the year (all sports):

- Totals with comparisons (full days, films, marathons, trips around the Earth,
  Everests or Eiffel Towers) and an estimated heartbeat count when heart-rate
  data is there
- Top sport, peak month, a calendar heatmap of every day, your weekday and
  start-time rhythm, the places you trained in, longest streak, five longest
  efforts and biggest climb
- This year against last year (on the same dates while the year is running)
- A playful activity personality (The Early Bird, The Mountain Goat, The
  Metronome, …)
- A summary card you can save as a 1080×1920 image, or share from your phone
- Tap the right side or press → for the next slide, the left side or ← to go
  back; press and hold or Space to pause; Esc closes it

**Compare**, all years at once:

- Running-total chart: one line per year (up to the 4 most recent), so you can
  see whether you're ahead of last year on any date
- Side-by-side table of every year (activities, distance, time, time per week,
  elevation, active days, longest streak, each sport), with the change from the
  year before. While the current year is still running, every year is counted
  from Jan 1 to the same date; "Full years" switches that off.

**Places**: where you trained, one card per country with a map and a list.

- Garmin's CSV has no coordinates, but outdoor activities are named after the
  town ("Košice Beh", "Valencia Running"). The town is read from that name and
  looked up in a list of places that ships with the site.
- "Hide indoor and virtual rides" is on by default and leaves out ROUVY, Zwift,
  treadmill and similar. It only affects places, never the totals.
- If several towns share a name, the one near your other activities is used; a
  "?" marks the ones where that was a close call.
- The account data export (JSON) can carry a location name and start
  coordinates; those are used when they are there.

**Poster**: the year (or all years) on one A4/A3 page with an optional name, in a
light or dark style. Save it as a 2480×3507 PNG, share it, or print it to
paper or a vector PDF.

Also: km/mi toggle, light and dark mode, works on phones.

The visual style (light cards, pill navigation, thin numerals, a dark panel
with gradient cards) takes its cue from an "AI wellness dashboard" concept
shot on Dribbble; all content and graphics here are drawn from your own data.

## Getting your data out of Garmin

**Quick: activities CSV.** In Garmin Connect on the web, go to *Activities → All
Activities*, scroll down until everything you want has loaded (the export only
includes loaded rows), then click *Export CSV*. If your Garmin account uses statute
units, pick "miles and feet" before adding the file.

**Complete history: account data export.** In Garmin Connect, open *Account
settings → Data Management → Export Your Data*. Garmin emails you a zip. Unzip it
and add every `DI_CONNECT/DI-Connect-Fitness/*_summarizedActivities.json` file.

You can add several files, in either format. Activities that are already loaded
(same start time and sport) are skipped.

## Development

Needs Node 20.19+.

```sh
npm install
npm run dev       # local dev server with hot reload
npm test          # unit tests for parsing and stats (Node's built-in runner)
npm run build     # static site in dist/
npm run preview   # serve the built site locally
npm run sample    # regenerate public/samples/sample-activities.csv
npm run geo -- <folder>   # rebuild public/geo from GeoNames dumps (see scripts/make-geo.mjs)
```

The build uses relative paths, so `dist/` can be hosted anywhere static
(GitHub Pages, Netlify, Cloudflare Pages, any file server).

## Project layout

```
index.html                   Vite entry
src/main.jsx                 React root
src/App.jsx                  state (in memory), importing files, page layout
src/components/              UI: header, dashboard and compare views, charts, cards
src/hooks/                   element width (for charts), page-wide file drop
src/lib/garmin.js            Garmin CSV / JSON parsing into one activity shape
src/lib/csv.js               CSV parser
src/lib/categories.js        activity type → sport category (and colour order)
src/lib/stats.js             totals, per sport / month / year, running totals
src/lib/measures.js          distance / time / count values and chart scales
src/lib/format.js            number, distance and duration formatting
src/lib/insights.js          the plain-language sentences on the insight card
src/i18n/                    texts in English, Slovak and Czech, plural forms
src/lib/places.js            town from the activity name, coordinates, countries
src/lib/geo.js               loading the map data, fitting a country, map labels
src/lib/ring.js, palette.js  shared by the page, the poster and share images
src/lib/exportSvg.js         poster SVG to PNG with the font embedded
src/components/Poster.jsx    the poster, one SVG for preview, PNG and print
src/lib/story.js             numbers and personality for the year story
src/lib/shareImage.js        the story's 1080x1920 share image (canvas)
src/components/story/        the story player, slides and their styles
src/styles.css               styles and colour tokens (light and dark)
public/geo/                  town names with coordinates, country outlines (gzip)
public/samples/              made-up sample data in Garmin CSV format
scripts/make-sample.mjs      sample-data generator
test/                        unit tests
```

## Notes and limitations

- The activities CSV is read in English, Slovak and Czech: column names
  ("Typ aktivity", "Dátum"/"Datum", "Vzdialenosť"/"Vzdálenost", "Čas jazdy", …)
  and activity names ("Beh"/"Běh", "Bicyklovanie", "Chôdza"/"Chůze",
  "Posilňovanie", …) are matched with accents ignored. Activity names stay as
  exported. The Slovak version is tested against a real export; the Czech
  column names follow Garmin's Czech wording, with looser matching as a
  fallback.
- Garmin's CSV has no unit column, so you have to say whether your account uses
  metric or statute units. Swims are read in pool units (m or yd).
- In the account data export, distances are in centimetres, times in
  milliseconds and calories in kilojoules. The importer converts all of them.
- Multisport parents (e.g. triathlons) are dropped from the JSON export when
  their individual legs are also present, so nothing is counted twice.
- Zip files aren't read directly yet: unzip the export first.
- Places need Garmin's automatic activity names. Renamed activities have no
  town, unless the JSON export provides a location.
- Map data: town names and coordinates from [GeoNames](https://www.geonames.org)
  (CC BY 4.0; every Slovak and Czech village, neighbouring countries near the
  border, European towns over 500 and other towns over 10,000 people), country
  borders from [Natural Earth](https://www.naturalearthdata.com) (public
  domain). The files are part of the site and are loaded only when places are
  shown.
- The Outfit font is bundled with the site (via `@fontsource-variable/outfit`),
  so the page makes no requests to font services or anywhere else.
- The sport colours and the year-line colours were checked for colour-blind
  separation. If you change them, keep the order in `src/lib/categories.js` and
  the `--cat-*` tokens in `src/styles.css` in sync.
