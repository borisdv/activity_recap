# activity_recap

**Your year in motion.** A Spotify Wrapped / Strava Year in Sport–style story of your training year, built from your own activity export.

Drop in your data and tap through a full-screen story:

- **Totals that land.** Activities, hours, distance and climbing, each with a comparison: marathons, % of the way around the Earth, Everests, Eiffel Towers, full days.
- **Your top sport**, with hours by sport.
- **Peak season**: hours per month, with your biggest month highlighted.
- **Every day, accounted for**: a calendar heatmap of the whole year.
- **Your rhythm**: favourite weekday and the hour you usually start.
- **Longest streak** of consecutive active days.
- **Greatest hits**: your 5 longest efforts, plus your biggest climb.
- **Ride or die**: the gear you used most (Strava).
- **This year vs last year**, as a short table.
- **Your activity personality**, e.g. *The Early Bird*, *The Mountain Goat*, *The Metronome*, *The Weekend Warrior*, *The Multisport Maverick*…
- **A shareable summary card**, saved as a 1080×1920 PNG (story-sized) or sent with the native share sheet on mobile.

Everything runs in the browser. Your files are never uploaded anywhere.

## Use it

Open `index.html`. There's no build step, no dependencies and no server; double-clicking the file works. You can also host the folder on GitHub Pages or any static host.

No data handy? Click **Try the demo** (or open `index.html#demo`).

### Supported data

| Source | What to drop in |
|---|---|
| **Strava** | The bulk export `.zip` as-is, or the `activities.csv` from inside it |
| **Garmin Connect** | The `Activities.csv` from *Activities → All Activities → Export CSV* (set the km/mi toggle to your Garmin units first) |
| **Anything else** | One or more `.gpx` / `.tcx` files, gzipped (`.gz`) is fine |

**Getting your Strava export:** on strava.com go to *Settings → My Account → Download or Delete Your Account → Request your archive*. Strava emails you a link, usually within a few hours.

The zip reader only reads the parts of the archive it needs, so multi-GB exports are fine. If the zip has no `activities.csv`, the app falls back to the GPX/TCX files inside it. `.fit` files aren't supported yet.

### Controls

- Tap or click the right side (or press **→**) for the next slide; the left side (or **←**) goes back.
- **Press and hold** to pause, or use the pause button / **Space**. **Esc** closes the story.
- Hover any bar or calendar day for details. Slides pause while you hover.

## Project layout

```
index.html        landing page + story player markup
css/style.css     all styling (slide themes, charts, landing)
js/util.js        formatting, units, dates
js/sports.js      maps Strava/Garmin/GPX activity types to sports
js/parsers.js     CSV (Strava, Garmin), GPX, TCX, zip + gzip readers
js/stats.js       totals, streaks, rhythm, top efforts, personality
js/demo.js        deterministic demo data
js/charts.js      SVG bar charts, ranked bars, calendar heatmap
js/slides.js      the story slides
js/story.js       the tap-through player (progress, autoplay, hold-to-pause)
js/share.js       the shareable PNG card
js/app.js         wiring: file loading, year picker, play
```

Plain scripts (no modules), so the page also works from `file://`.
