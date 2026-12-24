// Known Windguru spots. Windguru has no public coordinate search, so a new
// spot needs its ID looked up by hand on windguru.cz.
const ARGENTINA_TIME_ZONE = 'America/Argentina/Buenos_Aires';

export const SPOTS = [
  { id: 'la-plata', name: 'La Plata', lat: -34.9214, lon: -57.9544, windguruSpotId: '58361', timezone: ARGENTINA_TIME_ZONE },
  { id: 'bariloche', name: 'Bariloche', lat: -41.1335, lon: -71.3103, windguruSpotId: '64141', timezone: ARGENTINA_TIME_ZONE },
  { id: 'jacobacci', name: 'Ingeniero Jacobacci', lat: -41.3292, lon: -69.55, windguruSpotId: '209865', timezone: ARGENTINA_TIME_ZONE }
];

export const DEFAULT_SPOT_ID = 'la-plata';
// A searched city should not inherit the forecast of a spot in another town.
export const WINDGURU_MAX_DISTANCE_KM = 30;

const EARTH_RADIUS_KM = 6371;

export function distanceKm(latA, lonA, latB, lonB) {
  const toRad = deg => (deg * Math.PI) / 180;
  const dLat = toRad(latB - latA);
  const dLon = toRad(lonB - lonA);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(latA)) * Math.cos(toRad(latB)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

export function nearestSpot(lat, lon, spots = SPOTS) {
  let best = null;
  for (const spot of spots) {
    const km = distanceKm(lat, lon, spot.lat, spot.lon);
    if (!best || km < best.distanceKm) best = { spot, distanceKm: km };
  }
  return best;
}

/**
 * Windguru first: use the nearest known spot when it is close enough,
 * otherwise fall back to Open-Meteo with the exact coordinates.
 */
export function resolveSourceForCoordinates(lat, lon, spots = SPOTS) {
  const nearest = nearestSpot(lat, lon, spots);
  if (nearest && nearest.distanceKm <= WINDGURU_MAX_DISTANCE_KM) {
    return { provider: 'windguru', spot: nearest.spot, distanceKm: nearest.distanceKm };
  }
  return { provider: 'openmeteo', lat, lon, nearest };
}
