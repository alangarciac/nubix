#!/usr/bin/env node
'use strict';

// Looks up a Windguru spot ID and prints the entry to paste into js/spots.js.
// Windguru has no public search, so find the ID in the spot's URL
// (https://www.windguru.cz/<ID>) and run:  node scripts/windguru-spot.js <ID>
//
// NOTE: this uses an undocumented Windguru endpoint. It is a maintenance
// helper only and must never be called from the app itself.

const ENDPOINT = 'https://www.windguru.cz/int/iapi.php?q=forecast_spot&id_spot=';

function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Builds the js/spots.js entry from Windguru's `forecast_spot` payload. */
function formatSpotEntry(payload, spotId) {
  const spot = payload && payload.spots && payload.spots[spotId];
  if (!spot || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lon)) {
    throw new Error(`Windguru does not know spot ${spotId}`);
  }
  const fields = [
    `id: '${slugify(spot.spotname)}'`,
    `name: '${String(spot.spotname).replace(/'/g, "\\'")}'`,
    `lat: ${spot.lat}`,
    `lon: ${spot.lon}`,
    `windguruSpotId: '${spotId}'`,
    `timezone: '${spot.tzid || spot.tz || 'UTC'}'`
  ];
  return `  { ${fields.join(', ')} }`;
}

async function main(argv) {
  const spotId = String(argv[2] || '').trim();
  if (!/^\d+$/.test(spotId)) {
    console.error('Usage: node scripts/windguru-spot.js <numeric spot id>');
    process.exit(1);
  }
  const res = await fetch(`${ENDPOINT}${spotId}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (nubix maintenance script)', Referer: 'https://www.windguru.cz/' }
  });
  const payload = await res.json();
  const entry = formatSpotEntry(payload, spotId);
  console.log('Add this to SPOTS in js/spots.js (and check the name/country are what you expect):\n');
  console.log(`${entry},`);
  const spot = payload.spots[spotId];
  console.log(`\n${spot.spotname}, ${spot.country}, alt ${spot.alt} m`);
}

module.exports = { formatSpotEntry, slugify };

if (require.main === module) {
  main(process.argv).catch(err => {
    console.error(err.message);
    process.exit(1);
  });
}
