// City search through Open-Meteo's geocoding API (CORS-enabled, no API key).

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const MIN_QUERY_LENGTH = 2;
const MAX_RESULTS = 8;
const PRIORITY_COUNTRY = 'AR';

export function normalizeGeocodingResults(payload) {
  return (payload?.results || []).map(result => {
    const region = [result.admin1, result.country].filter(Boolean).join(', ');
    return {
      name: result.name,
      admin1: result.admin1 || '',
      country: result.country || '',
      countryCode: result.country_code || '',
      lat: result.latitude,
      lon: result.longitude,
      timezone: result.timezone || null,
      label: region ? `${result.name} · ${region}` : result.name
    };
  });
}

/** Stable reorder: Argentina first, everything else keeps the API's relevance order. */
export function prioritizeCountry(places, countryCode = PRIORITY_COUNTRY) {
  return [
    ...places.filter(place => place.countryCode === countryCode),
    ...places.filter(place => place.countryCode !== countryCode)
  ];
}

export function isSearchableQuery(query) {
  return String(query || '').trim().length >= MIN_QUERY_LENGTH;
}

export async function searchPlaces(query, { signal } = {}) {
  const name = String(query || '').trim();
  if (!isSearchableQuery(name)) return [];

  const params = new URLSearchParams({
    name,
    count: String(MAX_RESULTS),
    language: 'es',
    format: 'json'
  });
  let res;
  try {
    res = await fetch(`${GEOCODING_URL}?${params}`, { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('No se pudo conectar con el buscador de ciudades.');
  }
  if (!res.ok) throw new Error('El buscador de ciudades no respondió.');
  return prioritizeCountry(normalizeGeocodingResults(await res.json()));
}
