# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Requires Node >= 22 (`engines` in `package.json`; Node 18 and 20 are end-of-life). Run `npm audit` after touching dependencies.
- `npm start` — runs `server.js` on `PORT` (default 3000). No build step, no linter configured.
- `npm test` — Node's native test runner (`node --test`). Single file: `node --test test/windguru.test.js`; single test: `node --test --test-name-pattern="toKmh" test/windguru.test.js`.
- The `getForecastText` integration test hits the real `micro.windguru.cz` API (spot La Plata, `58361`), so it needs network access and can fail for upstream reasons.

## Architecture

Weather dashboard (UI text and README are in Spanish): a vanilla ES-module frontend plus a tiny Express proxy.

- `server.js` exposes `GET /health`, `GET /api/forecast?spotId=&tz=` (hourly Windguru JSON, used by the frontend), `GET /api/windguru?spotId=&tz=` (legacy daily plain text) and `GET /api/metno?lat=&lon=` (MET Norway proxy; needs the `NUBIX_CONTACT` env var for the User-Agent, otherwise 503). It then serves the repo root as static files, with a catch-all that returns `index.html`. `express.static(__dirname)` serves the whole root, so anything placed there is publicly reachable.
- `services/windguru.js` is the only backend logic. It fetches `micro.windguru.cz` (model `all`, fixed var list), parses it with `parseWindguruRaw`, and either aggregates to two slots per day as synthetic Windguru text (`getForecastText`, kept for its contract and tests) or returns hourly entries (`getHourlyForecast`). Both are cached in memory for 10 minutes per `(spotId, tz)`. `tz === '-3'` maps to `America/Argentina/Buenos_Aires`; any other value falls back to UTC.
- Frontend: `index.html` is only the page shell; styles are in `css/` and code in `js/` (no build step; `js/package.json` sets `"type": "module"` so Node can import the pure modules in tests).
  - `providers/windguru.js`, `providers/openmeteo.js` and `providers/metno.js` normalize to the same hourly model (`ts`, `dateKey`, `localHour`, `tempC`, `feelsC`, `precipMm` + `stepHours`, `snowCm`, ...). Everything else (`forecast.js`, `snow.js`, `outfit.js`) works only on that model, so it is provider-agnostic and DOM-free.
  - Location flow (`main.js`, `location-store.js`, `source.js`, `spots.js`): a location is a plain object (`geo`, known `spot` or searched `place`, persisted in `localStorage` with a migration for the old string format). City search uses Open-Meteo geocoding (`geocoding.js`, `search-box.js`). Every location is reduced to coordinates: a Windguru spot within 30 km wins, otherwise Open-Meteo. `providers/index.js` runs the fallback chain Windguru -> Open-Meteo -> MET Norway and reports which one answered. Denied geolocation falls back to La Plata.
  - Providers that only give UTC times (MET Norway) get their wall-clock date/hour from `timezone.js`; the time zone comes from the geocoding result, the spot or the browser.
  - Windguru has no snowfall variable, so snow is estimated from precipitation at <= 1 °C and flagged `snowEstimated`. Open-Meteo reports `snowfall` directly.
  - Typography: Fredoka (Google Fonts) for headings and big numbers via `--font-display`, the system font stack for everything else via `--font-body` (both in `css/tokens.css`). Chart.js canvases don't inherit CSS fonts, so `js/chart-defaults.js` points them at `--font-body`.
  - Outfit images are optional: `js/outfit-assets.js` maps each key to an emoji and `assets/outfits/<key>.png`, falling back to the emoji when the file is missing. The files there are the optimized 256px versions, generated from 1024px masters (kept outside the repo) with `uv run scripts/optimize-icons.py <masters> assets/outfits`; the script equalizes their visual size, so don't resize or edit them by hand. Weather condition icons work the same way: `js/weather.js` gives each condition an `icon` key (with a night variant) pointing to `assets/weather/static/<key>.png` (hourly strip and daily list) and `assets/weather/animated/<key>.gif` (only the "Ahora" hero, falling back to the PNG, which is also used under `prefers-reduced-motion`); the emoji is the last fallback; `animated/loading.gif` is the loading overlay (CSS spinner fallback). The GIFs are used as delivered, only the static PNGs go through the optimizer (`--size 320`). Brand images live in `assets/brand/` and the UI icons (header buttons, chips, alerts, chevron, wind arrow) in `assets/ui/` (all of them are required, no emoji fallback); see `assets/README.md`.

## Deployment

Hosted on Render as a Web Service (`nubix`, https://nubix-9efw.onrender.com), auto-deploying from `main` with `npm ci` / `npm start`, health check `/health`. Env vars set in the Render dashboard: `NODE_VERSION=24` and `NUBIX_CONTACT` (see the README's "Despliegue en Render"). Merging to `main` publishes, so run `npm test` first.

## Gotchas

- Windguru has no public spot search (its autocomplete endpoint answers "Unauthorized"/"Not enough permission"), so new spots are added by hand to `js/spots.js`; `node scripts/windguru-spot.js <id>` prints the entry (it uses an undocumented endpoint, keep it out of the app).
- Open-Meteo's free tier is non-commercial only; MET Norway requires an identifying contact in the User-Agent (`NUBIX_CONTACT`).
- `client/` is untracked and contains only a built Vite output (`client/dist`), a `package-lock.json` and empty `src/` dirs, with no `package.json`. It isn't wired into the server. The root `src/` is empty too. Don't assume either is the active frontend.
- The root `package.json` has `express` as its only dependency, and the README's installation steps use npm (`package-lock.json`).
