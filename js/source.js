// Decides which provider to ask first for a location, and how to describe
// the one that finally answered.
import { resolveSourceForCoordinates } from './spots.js';
import { PROVIDER_LABELS } from './providers/index.js';

/**
 * @param {{kind:string, lat?:number, lon?:number, timezone?:string|null}} location
 * @param {{lat:number, lon:number}} [coordinates] device position for kind 'geo'
 * @param {string} fallbackTimeZone used when the location carries no time zone
 */
export function buildSource(location, coordinates, fallbackTimeZone) {
  const point = location.kind === 'geo' ? coordinates : location;
  const resolved = resolveSourceForCoordinates(point.lat, point.lon);

  if (resolved.provider === 'windguru') {
    return {
      provider: 'windguru',
      spot: resolved.spot,
      distanceKm: resolved.distanceKm,
      // The fallback providers should look at the spot itself, not at the searched point.
      lat: resolved.spot.lat,
      lon: resolved.spot.lon,
      timezone: resolved.spot.timezone
    };
  }
  return {
    provider: 'openmeteo',
    lat: point.lat,
    lon: point.lon,
    timezone: location.timezone || fallbackTimeZone
  };
}

/** "Windguru · spot Bariloche (a 12 km)", "Open-Meteo", "MET Norway (reserva)". */
export function describeProvider(source, usedProvider) {
  const label = PROVIDER_LABELS[usedProvider];
  if (usedProvider === 'windguru') {
    const km = Math.round(source.distanceKm || 0);
    // Non-breaking spaces keep "(a 9 km)" together when the note wraps on narrow screens.
    return `${label} · spot ${source.spot.name}${km >= 1 ? ` (a\u00a0${km}\u00a0km)` : ''}`;
  }
  return usedProvider === 'metno' ? `${label} (reserva)` : label;
}

export function sourceHorizonNote(daysShown, daysRequested, usedProvider) {
  if (daysShown >= daysRequested) return '';
  return `${PROVIDER_LABELS[usedProvider]} llega a ${daysShown} días.`;
}
