<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-on-dark-animated.gif">
    <img src="assets/brand/logo-on-light-animated.gif" alt="Nubix" width="320">
  </picture>
</p>

Lightweight weather dashboard with 7- and 14-day forecasts. Vanilla HTML/CSS/JavaScript frontend backed by a minimal Node/Express proxy.

**Live:** https://nubix-9efw.onrender.com

## Features

- Worldwide city search with a mobile-first, dark/light interface
- Current conditions, hourly outlook and 7/14-day forecast
- Outfit suggestions, snow alerts, and temperature and wind charts
- Automatic provider fallback: Windguru → Open-Meteo → MET Norway

## Tech stack

- **Frontend:** vanilla JavaScript (ES modules, no build step), [Chart.js](https://www.chartjs.org/)
- **Backend:** Node.js 22+, Express
- **Data:** [Windguru](https://www.windguru.cz), [Open-Meteo](https://open-meteo.com), [MET Norway](https://api.met.no)

## Getting started

```bash
npm install
npm start
```

The app is served at `http://localhost:3000`.

### Configuration

| Variable | Description |
|----------|-------------|
| `PORT` | Server port (default: `3000`). |
| `NUBIX_CONTACT` | Contact email or URL sent in the `User-Agent` to MET Norway. Without it, the MET Norway fallback is disabled. |

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Start the server. |
| `npm test` | Run the test suite (`node --test`). |

## API

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Health check. |
| `GET /api/forecast?spotId=` | Hourly forecast from Windguru (JSON). |
| `GET /api/metno?lat=&lon=` | MET Norway proxy. |

## Project structure

```
.
├── assets/      # Brand, UI, outfit and weather icons
├── css/         # Design tokens and styles
├── js/          # Frontend modules (providers, rendering, state)
├── services/    # Windguru and MET Norway clients
├── scripts/     # Maintenance scripts
├── test/        # Test suite
├── index.html
└── server.js
```

## Deployment

Deployed on [Render](https://render.com) as a Web Service from `main`.

| Setting | Value |
|---------|-------|
| Build command | `npm ci` |
| Start command | `npm start` |
| Health check path | `/health` |

<p align="center"><img src="assets/brand/mascot.gif" alt="Nubix" width="240"></p>
