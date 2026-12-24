# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm start` — runs `server.js` on `PORT` (default 3000). No build step, no linter configured.
- `npm test` — Node's native test runner (`node --test`). Single file: `node --test test/windguru.test.js`; single test: `node --test --test-name-pattern="toKmh" test/windguru.test.js`.
- The `getForecastText` integration test hits the real `micro.windguru.cz` API (spot La Plata, `58361`), so it needs network access and can fail for upstream reasons.

## Architecture

Weather dashboard (UI text and README are in Spanish): a vanilla ES-module frontend plus a tiny Express proxy.

- `server.js` exposes `GET /health`, `GET /api/forecast?spotId=&tz=` (hourly JSON, used by the frontend) and `GET /api/windguru?spotId=&tz=` (legacy daily plain text). It then serves the repo root as static files, with a catch-all that returns `index.html`. `express.static(__dirname)` serves the whole root, so anything placed there is publicly reachable.
- `services/windguru.js` is the only backend logic. It fetches `micro.windguru.cz` (model `all`, fixed var list), parses it with `parseWindguruRaw`, and either aggregates to two slots per day as synthetic Windguru text (`getForecastText`, kept for its contract and tests) or returns hourly entries (`getHourlyForecast`). Both are cached in memory for 10 minutes per `(spotId, tz)`. `tz === '-3'` maps to `America/Argentina/Buenos_Aires`; any other value falls back to UTC.
- Frontend: `index.html` is only the page shell; styles are in `css/` and code in `js/` (no build step; `js/package.json` sets `"type": "module"` so Node can import the pure modules in tests).
  - `providers/windguru.js` and `providers/openmeteo.js` normalize to the same hourly model (`ts`, `dateKey`, `localHour`, `tempC`, `feelsC`, `precipMm` + `stepHours`, `snowCm`, ...). Everything else (`forecast.js`, `snow.js`, `outfit.js`) works only on that model, so it is provider-agnostic and DOM-free.
  - Location flow (`main.js`, `spots.js`): the selector offers "Mi ubicación" plus the fixed spots. With coordinates, a Windguru spot within 50 km wins; otherwise Open-Meteo is called straight from the browser with those coordinates. Denied geolocation falls back to La Plata.
  - Windguru has no snowfall variable, so snow is estimated from precipitation at <= 1 °C and flagged `snowEstimated`. Open-Meteo reports `snowfall` directly.
  - Outfit images are optional: `js/outfit-assets.js` maps each key to an emoji and `assets/outfits/<key>.png`, falling back to the emoji when the file is missing.

## Gotchas

- Windguru has no public spot search by coordinates (its autocomplete endpoint answers "Unauthorized"), so new spots must be added by hand to `js/spots.js` with their windguru.cz ID.
- `client/` is untracked and contains only a built Vite output (`client/dist`), a `package-lock.json` and empty `src/` dirs, with no `package.json`. It isn't wired into the server. The root `src/` is empty too. Don't assume either is the active frontend.
- The root `package.json` has `express` as its only dependency, and the README's installation steps use npm (`package-lock.json`).
