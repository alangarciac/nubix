# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm start` — runs `server.js` on `PORT` (default 3000). No build step, no linter configured.
- `npm test` — Node's native test runner (`node --test`). Single file: `node --test test/windguru.test.js`; single test: `node --test --test-name-pattern="toKmh" test/windguru.test.js`.
- The `getForecastText` integration test hits the real `micro.windguru.cz` API (spot La Plata, `58361`), so it needs network access and can fail for upstream reasons.

## Architecture

Weather dashboard (UI text and README are in Spanish): a single-file vanilla frontend plus a tiny Express proxy.

- `index.html` (~1750 lines) holds all HTML, CSS and JS. Chart.js is loaded from a CDN, with no bundler or modules. Provider fetching/parsing, chart rendering and theme persistence (`localStorage` key `theme`) all live in the inline `<script>`.
- `server.js` exposes `GET /health`, `GET /api/windguru?spotId=&tz=`, then serves the repo root as static files, with a catch-all that returns `index.html`. Because `express.static(__dirname)` serves the whole root, anything placed there is publicly reachable.
- `services/windguru.js` is the only backend logic. Its public entry point is `getForecastText(spotId, tz)`, which:
  1. fetches hourly data from `micro.windguru.cz` (model `all`, fixed var list),
  2. parses it (`parseWindguruRaw`),
  3. aggregates it into two slots per day (`00h`/`12h`) over 14 projected days (`aggregateByDay`),
  4. re-emits it as **synthetic Windguru-style plain text** (`toSyntheticWindguruText`), with a 10-minute in-memory cache keyed by `(spotId, tz)`.

  The frontend parses that same text format, so changing the header or columns in `toSyntheticWindguruText` requires updating the parser in `index.html` too. `tz === '-3'` maps to `America/Argentina/Buenos_Aires`; any other value falls back to UTC.
- Open-Meteo is the alternate provider and is called directly from the browser, with no proxy involved.

## Gotchas

- The README documents `model` and `vars` query params for `/api/windguru`, but `server.js` only reads `spotId` and `tz`. Model and vars are hardcoded in `services/windguru.js`.
- `client/` is untracked and contains only a built Vite output (`client/dist`), a `package-lock.json` and empty `src/` dirs, with no `package.json`. It isn't wired into the server, which serves root `index.html`. The root `src/` is empty too. Don't assume either is the active frontend.
- The root `package.json` has `express` as its only dependency, and the README's installation steps use npm (`package-lock.json`).
