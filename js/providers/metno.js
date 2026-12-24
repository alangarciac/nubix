import { feelsLike } from '../outfit.js';
import { snowForEntry } from '../snow.js';
import { localParts, isDaylightHour } from '../timezone.js';

const MS_TO_KMH = 3.6;

const pad = n => String(n).padStart(2, '0');
const hasSnowSymbol = symbolCode => /snow|sleet/.test(symbolCode || '');
const toKmh = value => (Number.isFinite(value) ? Math.round(value * MS_TO_KMH * 10) / 10 : null);

/**
 * Normalizes MET Norway's locationforecast/complete payload.
 * Steps are 1 h at first and 6 h later, so precipitation comes from
 * next_1_hours when present and from next_6_hours otherwise.
 */
export function normalizeMetNo(payload, timeZone) {
  return payload.properties.timeseries.map(step => {
    const details = step.data.instant.details;
    const next = step.data.next_1_hours || step.data.next_6_hours || null;
    const stepHours = step.data.next_1_hours ? 1 : (step.data.next_6_hours ? 6 : 1);
    const ts = Date.parse(step.time);
    const { dateKey, localHour } = localParts(ts, timeZone);
    const windKmh = toKmh(details.wind_speed);

    const base = {
      iso: `${dateKey}T${pad(localHour)}:00`,
      ts,
      dateKey,
      localHour,
      isDay: isDaylightHour(localHour),
      tempC: details.air_temperature ?? null,
      feelsC: feelsLike(details.air_temperature, windKmh),
      rh: details.relative_humidity ?? null,
      cloudPct: details.cloud_area_fraction ?? 50,
      precipMm: next?.details?.precipitation_amount ?? 0,
      stepHours,
      windKmh,
      gustKmh: toKmh(details.wind_speed_of_gust),
      windDirDeg: details.wind_from_direction ?? null,
      snowCm: null
    };

    // MET Norway has no snowfall variable: trust its snow/sleet symbol, else
    // fall back to the cold-precipitation estimate.
    const snowing = hasSnowSymbol(next?.summary?.symbol_code) && base.precipMm > 0;
    const snow = snowing ? { cm: base.precipMm, estimated: true } : snowForEntry(base);
    return { ...base, snowCm: snow.cm, snowEstimated: snow.estimated };
  });
}

export async function fetchMetNo(lat, lon, timeZone) {
  const params = new URLSearchParams({ lat: lat.toFixed(4), lon: lon.toFixed(4) });
  let res;
  try {
    res = await fetch(`/api/metno?${params}`);
  } catch (error) {
    throw new Error('No se pudo conectar con el servidor de Nubix.');
  }
  if (!res.ok) throw new Error('No se pudieron cargar los datos de MET Norway.');
  return normalizeMetNo(await res.json(), timeZone);
}
