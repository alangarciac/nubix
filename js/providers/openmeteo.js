const HOURLY_VARIABLES = [
  'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'precipitation',
  'snowfall', 'cloud_cover', 'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'is_day'
].join(',');

const FORECAST_DAYS = 14;

/** Normalizes an Open-Meteo hourly response into the shared hourly model. */
export function normalizeOpenMeteo(payload) {
  const { hourly, utc_offset_seconds: offsetSeconds = 0 } = payload;
  return hourly.time.map((time, i) => ({
    iso: time,
    // Open-Meteo times are local wall-clock; shift to a real UTC timestamp.
    ts: Date.parse(`${time}:00Z`) - offsetSeconds * 1000,
    dateKey: time.slice(0, 10),
    localHour: Number(time.slice(11, 13)),
    isDay: hourly.is_day[i] === 1,
    tempC: hourly.temperature_2m[i],
    feelsC: hourly.apparent_temperature[i],
    rh: hourly.relative_humidity_2m[i],
    cloudPct: hourly.cloud_cover[i],
    precipMm: hourly.precipitation[i] ?? 0,
    stepHours: 1,
    windKmh: hourly.wind_speed_10m[i],
    gustKmh: hourly.wind_gusts_10m[i],
    windDirDeg: hourly.wind_direction_10m[i],
    snowCm: hourly.snowfall[i] ?? 0,
    snowEstimated: false
  }));
}

export async function fetchOpenMeteo(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: HOURLY_VARIABLES,
    timezone: 'auto',
    forecast_days: String(FORECAST_DAYS),
    wind_speed_unit: 'kmh'
  });
  let res;
  try {
    res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  } catch (error) {
    throw new Error('No se pudo conectar con Open-Meteo.');
  }
  if (!res.ok) throw new Error('No se pudieron cargar los datos de Open-Meteo.');
  return normalizeOpenMeteo(await res.json());
}
