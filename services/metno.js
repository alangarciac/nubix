'use strict';

// Proxy for MET Norway's locationforecast. The API asks every client to send
// an identifying User-Agent, which browsers cannot set, so calls go through here.

const BASE_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
const MIN_CACHE_MS = 10 * 60 * 1000;
const COORDINATE_DECIMALS = 4; // MET Norway rejects more precision than this

class MissingContactError extends Error {}
class InvalidCoordinatesError extends Error {}

/** Validates and rounds lat/lon coming from a query string. */
function parseCoordinates(latText, lonText) {
  const lat = Number(latText);
  const lon = Number(lonText);
  const valid = latText !== undefined && lonText !== undefined && String(latText).trim() !== ''
    && String(lonText).trim() !== '' && Number.isFinite(lat) && Number.isFinite(lon)
    && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  if (!valid) throw new InvalidCoordinatesError('Invalid lat/lon query parameters');
  const round = n => Number(n.toFixed(COORDINATE_DECIMALS));
  return { lat: round(lat), lon: round(lon) };
}

/** Cache lifetime: the upstream `Expires`, but never shorter than MIN_CACHE_MS. */
function cacheExpiry(expiresHeader, nowMs) {
  const upstream = Date.parse(expiresHeader || '');
  const minimum = nowMs + MIN_CACHE_MS;
  return Number.isFinite(upstream) ? Math.max(upstream, minimum) : minimum;
}

function createMetNoService({ fetchImpl = fetch, getContact = () => process.env.NUBIX_CONTACT, now = Date.now } = {}) {
  const cache = new Map();

  async function getForecast(latText, lonText) {
    const contact = String(getContact() || '').trim();
    if (!contact) throw new MissingContactError('NUBIX_CONTACT is not set (MET Norway requires a contact in the User-Agent)');

    const { lat, lon } = parseCoordinates(latText, lonText);
    const key = `${lat}:${lon}`;
    const hit = cache.get(key);
    if (hit && now() < hit.expiresAt) return hit.value;

    const res = await fetchImpl(`${BASE_URL}?lat=${lat}&lon=${lon}`, {
      headers: { 'User-Agent': `Nubix/1.0 (${contact})` }
    });
    if (!res.ok) throw new Error(`MET Norway responded with ${res.status}`);

    const value = await res.json();
    cache.set(key, { value, expiresAt: cacheExpiry(res.headers.get('expires'), now()) });
    return value;
  }

  return { getForecast };
}

module.exports = {
  createMetNoService,
  parseCoordinates,
  cacheExpiry,
  MissingContactError,
  InvalidCoordinatesError
};
