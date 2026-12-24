import { feelsLike } from '../outfit.js';
import { snowForEntry } from '../snow.js';

const DAY_START_HOUR = 7;
const DAY_END_HOUR = 20;

/** Normalizes the /api/forecast payload into the shared hourly model. */
export function normalizeWindguru(payload) {
  return payload.hourly.map(entry => {
    const localHour = Number(entry.iso.slice(11, 13));
    const base = {
      iso: entry.iso,
      ts: Date.parse(entry.iso),
      dateKey: entry.iso.slice(0, 10),
      localHour,
      isDay: localHour >= DAY_START_HOUR && localHour < DAY_END_HOUR,
      tempC: entry.tempC,
      feelsC: feelsLike(entry.tempC, entry.windKmh),
      rh: entry.rh,
      cloudPct: entry.cloudPct ?? 50,
      precipMm: entry.precipMm,
      stepHours: entry.stepHours,
      windKmh: entry.windKmh,
      gustKmh: entry.gustKmh,
      windDirDeg: entry.windDirDeg,
      snowCm: null
    };
    // Windguru has no snowfall variable: estimate it, but keep the flag.
    const snow = snowForEntry(base);
    return { ...base, snowCm: snow.cm, snowEstimated: snow.estimated };
  });
}

export async function fetchWindguru(spotId) {
  const params = new URLSearchParams({ spotId, tz: '-3' });
  let res;
  try {
    res = await fetch(`/api/forecast?${params}`);
  } catch (error) {
    throw new Error('No se pudo conectar con el servidor de Nubix.');
  }
  if (!res.ok) throw new Error('No se pudieron cargar los datos de Windguru.');
  return normalizeWindguru(await res.json());
}
