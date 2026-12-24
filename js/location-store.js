// The selected location is a plain object so every kind (device, known spot,
// searched city) goes through the same pipeline:
//   { kind: 'geo' }
//   { kind: 'spot',  id, name, lat, lon, timezone }
//   { kind: 'place', name, label, lat, lon, timezone }
import { SPOTS, DEFAULT_SPOT_ID } from './spots.js';

export const MAX_RECENT_PLACES = 5;

export const GEO_LOCATION = Object.freeze({ kind: 'geo' });

export function spotLocation(spot) {
  return { kind: 'spot', id: spot.id, name: spot.name, lat: spot.lat, lon: spot.lon, timezone: spot.timezone };
}

export function placeLocation(place) {
  return {
    kind: 'place',
    name: place.name,
    label: place.label || place.name,
    lat: place.lat,
    lon: place.lon,
    timezone: place.timezone || null
  };
}

export const defaultLocation = () => spotLocation(SPOTS.find(s => s.id === DEFAULT_SPOT_ID));

export function locationKey(location) {
  if (location.kind === 'geo') return 'geo';
  if (location.kind === 'spot') return `spot:${location.id}`;
  return `place:${location.lat.toFixed(3)}:${location.lon.toFixed(3)}`;
}

const isCoordinate = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;

function isValidLocation(location) {
  if (!location || typeof location !== 'object') return false;
  if (location.kind === 'geo') return true;
  if (location.kind === 'spot') return SPOTS.some(s => s.id === location.id);
  return location.kind === 'place'
    && typeof location.name === 'string' && location.name.length > 0
    && isCoordinate(location.lat, 90) && isCoordinate(location.lon, 180);
}

/**
 * Reads what was stored. Understands the older string format ('geo',
 * 'spot:<id>') and returns null when the value is missing or unusable.
 */
export function parseStoredLocation(raw) {
  if (!raw) return null;
  if (raw === 'geo') return GEO_LOCATION;
  if (raw.startsWith('spot:')) {
    const spot = SPOTS.find(s => s.id === raw.slice('spot:'.length));
    return spot ? spotLocation(spot) : null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!isValidLocation(parsed)) return null;
    // Spots are always rebuilt from the code so edits to js/spots.js apply.
    if (parsed.kind === 'spot') return spotLocation(SPOTS.find(s => s.id === parsed.id));
    return parsed;
  } catch (error) {
    return null;
  }
}

export function parseRecentPlaces(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.filter(p => p?.kind === 'place' && isValidLocation(p)) : [];
  } catch (error) {
    return [];
  }
}

/** Puts `place` first, drops duplicates and keeps at most MAX_RECENT_PLACES. */
export function addRecentPlace(recent, place) {
  const key = locationKey(place);
  return [place, ...recent.filter(p => locationKey(p) !== key)].slice(0, MAX_RECENT_PLACES);
}
