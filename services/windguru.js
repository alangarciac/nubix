'use strict';

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 min
const cache = new Map();

const WINDGURU_VARS = 'TMP,RH,LCLD,MCLD,HCLD,APCP1,APCP,WSPD,GUST,WDIRN';
const WINDGURU_MODEL_MIXED = 'all';
const TZ_ARGENTINA = 'America/Argentina/Buenos_Aires';
const DEFAULT_DAYS = 14;

const CARDINAL_TO_DEG = {
  N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5,
  S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5
};

const DATA_LINE_REGEX = /^\s*[A-Za-z]{3}\s+(\d{1,2})\.\s+(\d{2})h\s+(.+)$/;

function getCached(key) {
  const entry = cache.get(key);
  if (!entry || Date.now() > entry.expiresAt) return null;
  return entry.value;
}

function setCached(key, value) {
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function getProjectedDays(timeZone, count) {
  const result = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric'
    }).formatToParts(d);
    const weekday = (parts.find(p => p.type === 'weekday')?.value || '').slice(0, 3);
    const day = Number(parts.find(p => p.type === 'day')?.value || 0);
    const month = Number(parts.find(p => p.type === 'month')?.value || 0);
    const year = Number(parts.find(p => p.type === 'year')?.value || 0);
    result.push({ weekday, day, month, year });
  }
  return result;
}

function toKmh(value) {
  if (value == null || !Number.isFinite(value)) return null;
  return value * 1.852;
}

function parseWindDirection(value) {
  if (value == null) return null;
  if (Number.isFinite(Number(value))) return (Number(value) % 360 + 360) % 360;
  const key = String(value).trim().toUpperCase();
  return CARDINAL_TO_DEG[key] ?? null;
}

function parseWindguruRaw(text) {
  const lines = String(text || '').split('\n');
  const hourlyByKey = new Map();
  let variableNames = [];
  let varIndex = {};

  for (const line of lines) {
    if (line.includes('Date') && line.includes('TMP')) {
      variableNames = line.trim().split(/\s+/).filter(t => t !== 'Date');
      varIndex = {};
      variableNames.forEach((name, i) => { varIndex[name] = i; });
      continue;
    }

    const match = line.match(DATA_LINE_REGEX);
    if (!match) continue;

    const day = Number(match[1]);
    const hour = match[2].replace('h', '');
    const rawTokens = match[3].trim().split(/\s+/);
    const values = rawTokens.map(v => (Number.isFinite(Number(v)) ? Number(v) : null));

    const pick = (names) => {
      for (const n of names) {
        if (varIndex[n] !== undefined) return values[varIndex[n]];
      }
      return null;
    };
    const pickRaw = (names) => {
      for (const n of names) {
        if (varIndex[n] !== undefined) return rawTokens[varIndex[n]];
      }
      return null;
    };

    const tmp = pick(['TMP']);
    const rh = pick(['RH']);
    const lcld = pick(['LCLD']);
    const mcld = pick(['MCLD']);
    const hcld = pick(['HCLD']);
    const wsp = pick(['WSPD', 'WSP', 'WINDSPD', 'WIND']);
    const gust = pick(['GUST']);
    const wdirRaw = pickRaw(['WDIRN', 'WDIR', 'WDEG', 'WINDDIR']);
    const wdir = parseWindDirection(wdirRaw ?? pick(['WDIRN', 'WDIR', 'WDEG', 'WINDDIR']));
    const apcp1 = pick(['APCP1']);
    const apcp = pick(['APCP']);

    const key = `${day}-${hour}`;
    const wspKmh = toKmh(wsp);
    const gustKmh = toKmh(gust);

    if (!hourlyByKey.has(key)) {
      hourlyByKey.set(key, {
        tmp: [], rh: [], lcld: [], mcld: [], hcld: [],
        wsp: [], gust: [], wdir: [], apcp1: [], apcp: []
      });
    }
    const row = hourlyByKey.get(key);
    if (tmp != null) row.tmp.push(tmp);
    if (rh != null) row.rh.push(rh);
    if (lcld != null) row.lcld.push(lcld);
    if (mcld != null) row.mcld.push(mcld);
    if (hcld != null) row.hcld.push(hcld);
    if (wspKmh != null) row.wsp.push(wspKmh);
    if (gustKmh != null) row.gust.push(gustKmh);
    if (wdir != null) row.wdir.push(wdir);
    if (apcp1 != null) row.apcp1.push(apcp1);
    if (apcp != null) row.apcp.push(apcp);
  }

  return hourlyByKey;
}

function combinedCloudPct(lcld, mcld, hcld) {
  const L = (lcld != null && Number.isFinite(lcld)) ? Math.max(0, Math.min(100, lcld)) / 100 : 0;
  const M = (mcld != null && Number.isFinite(mcld)) ? Math.max(0, Math.min(100, mcld)) / 100 : 0;
  const H = (hcld != null && Number.isFinite(hcld)) ? Math.max(0, Math.min(100, hcld)) / 100 : 0;
  return 100 * (1 - (1 - L) * (1 - M) * (1 - H));
}

function aggregateByDay(hourlyByKey, projectedDays) {
  return projectedDays.map(({ day }) => {
    const dayNum = Number(day);
    let maxTemp = -Infinity;
    let minTemp = Infinity;
    let maxSustained = -Infinity;
    let maxGust = -Infinity;
    let rhSum = 0;
    let rhCount = 0;
    let precipSum = 0;
    let windDirX = 0;
    let windDirY = 0;
    const cloudHourly = [];

    for (const [key, row] of hourlyByKey) {
      const [d] = key.split('-').map(Number);
      if (d !== dayNum) continue;

      if (row.tmp.length) {
        maxTemp = Math.max(maxTemp, ...row.tmp);
        minTemp = Math.min(minTemp, ...row.tmp);
      }
      if (row.rh.length) {
        rhSum += row.rh.reduce((a, b) => a + b, 0) / row.rh.length;
        rhCount += 1;
      }
      const l = row.lcld.length ? row.lcld.reduce((a, b) => a + b, 0) / row.lcld.length : null;
      const m = row.mcld.length ? row.mcld.reduce((a, b) => a + b, 0) / row.mcld.length : null;
      const h = row.hcld.length ? row.hcld.reduce((a, b) => a + b, 0) / row.hcld.length : null;
      if (l != null || m != null || h != null) cloudHourly.push(combinedCloudPct(l, m, h));

      if (row.wsp.length) {
        const hourlySustained = row.wsp.reduce((a, b) => a + b, 0) / row.wsp.length;
        maxSustained = Math.max(maxSustained, hourlySustained);
      }
      if (row.gust.length) {
        const hourlyGust = row.gust.reduce((a, b) => a + b, 0) / row.gust.length;
        maxGust = Math.max(maxGust, hourlyGust);
      }
      if (row.apcp1.length) precipSum += row.apcp1.reduce((a, b) => a + b, 0) / row.apcp1.length;
      else if (row.apcp.length) precipSum += row.apcp.reduce((a, b) => a + b, 0) / row.apcp.length;
      if (row.wdir.length && row.wsp.length) {
        const wdirDeg = row.wdir.reduce((a, b) => a + b, 0) / row.wdir.length;
        const wspAvg = row.wsp.reduce((a, b) => a + b, 0) / row.wsp.length;
        const rad = (wdirDeg * Math.PI) / 180;
        windDirX += wspAvg * Math.cos(rad);
        windDirY += wspAvg * Math.sin(rad);
      }
    }

    const cloudPct = cloudHourly.length
      ? Math.round((cloudHourly.reduce((a, b) => a + b, 0) / cloudHourly.length) * 10) / 10
      : null;
    const sustainedMax = maxSustained === -Infinity ? null : maxSustained;
    const gustMax = maxGust === -Infinity ? null : maxGust;
    let windDirDeg = null;
    if (windDirX !== 0 || windDirY !== 0) {
      windDirDeg = Math.round((Math.atan2(windDirY, windDirX) * 180 / Math.PI + 360) % 360);
    }

    return {
      day: dayNum,
      max_temperature: maxTemp === -Infinity ? null : Math.round(maxTemp * 10) / 10,
      min_temperature: minTemp === Infinity ? null : Math.round(minTemp * 10) / 10,
      cloud_pct: cloudPct,
      wind_sustained_kmh: sustainedMax != null ? Math.round(sustainedMax * 10) / 10 : null,
      wind_gust_kmh: gustMax != null ? Math.round(gustMax * 10) / 10 : null,
      wind_dir_deg: windDirDeg,
      rh: rhCount ? Math.round((rhSum / rhCount) * 10) / 10 : 50,
      precip: Math.max(0, Math.round(precipSum * 10) / 10)
    };
  });
}

function toSyntheticWindguruText(projectedDays, dailyAggregates) {
  const lines = ['Date TMP RH LCLD MCLD HCLD APCP1 APCP SNOW WSP GUST WDIR'];

  projectedDays.forEach((proj, i) => {
    const agg = dailyAggregates[i];
    if (!agg || (agg.max_temperature == null && agg.min_temperature == null)) return;
    const cloud = agg.cloud_pct != null ? Math.round(Math.max(0, Math.min(100, agg.cloud_pct))) : 0;
    const wsp = agg.wind_sustained_kmh ?? 0;
    const wdir = agg.wind_dir_deg != null ? Math.round(agg.wind_dir_deg) : 0;
    const rh = agg.rh ?? 50;
    const minT = agg.min_temperature ?? agg.max_temperature;
    const maxT = agg.max_temperature ?? agg.min_temperature;
    const precip = (agg.precip != null && agg.precip > 0) ? agg.precip : 0;
    lines.push(`${proj.weekday}  ${proj.day}. 00h  ${minT} ${rh} ${cloud} ${cloud} ${cloud} ${precip} 0 0 ${wsp} 0 ${wdir}`);
    lines.push(`${proj.weekday}  ${proj.day}. 12h  ${maxT} ${rh} ${cloud} ${cloud} ${cloud} 0 0 0 ${wsp} 0 ${wdir}`);
  });

  return lines.join('\n');
}

async function fetchWindguruText(spotId, tz) {
  const params = new URLSearchParams({
    s: spotId,
    m: WINDGURU_MODEL_MIXED,
    v: WINDGURU_VARS,
    tz
  });

  const res = await fetch(`https://micro.windguru.cz/?${params}`, {
    headers: { 'User-Agent': 'nubix-windguru-proxy/1.0' }
  });

  if (!res.ok) throw new Error((await res.text()) || 'Windguru upstream error');

  let text = await res.text();
  const preMatch = text.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  if (preMatch) text = preMatch[1];
  return text;
}

function resolveTimeZone(tz) {
  return tz === '-3' ? TZ_ARGENTINA : 'UTC';
}

async function fetchAndProcessWindguru(spotId, tz) {
  const text = await fetchWindguruText(spotId, tz);
  const projectedDays = getProjectedDays(resolveTimeZone(tz), DEFAULT_DAYS);
  const hourlyByKey = parseWindguruRaw(text);
  if (hourlyByKey.size === 0) throw new Error('No se pudo interpretar la respuesta de Windguru');

  const dailyAggregates = aggregateByDay(hourlyByKey, projectedDays);
  return toSyntheticWindguruText(projectedDays, dailyAggregates);
}

function average(values) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

function round1(value) {
  return value == null ? null : Math.round(value * 10) / 10;
}

// "-3" -> "-03:00"; the Windguru text is already expressed in that offset.
function formatUtcOffset(tz) {
  const hours = Number(tz);
  if (!Number.isFinite(hours)) return 'Z';
  const sign = hours < 0 ? '-' : '+';
  return `${sign}${String(Math.abs(Math.trunc(hours))).padStart(2, '0')}:00`;
}

/**
 * One entry per forecast step (hourly for the first days, 3-hourly later).
 * precipMm covers the step (APCP1 = 1h, APCP = 3h) and stepHours says which.
 */
function toHourlyEntries(hourlyByKey, projectedDays, tz) {
  const dayToDate = new Map();
  projectedDays.forEach(({ day, month, year }) => {
    if (!dayToDate.has(day)) dayToDate.set(day, { month, year });
  });
  const offset = formatUtcOffset(tz);
  const entries = [];

  for (const [key, row] of hourlyByKey) {
    const [dayText, hourText] = key.split('-');
    const date = dayToDate.get(Number(dayText));
    if (!date) continue;

    const pad = n => String(n).padStart(2, '0');
    const cloud = (row.lcld.length || row.mcld.length || row.hcld.length)
      ? combinedCloudPct(average(row.lcld), average(row.mcld), average(row.hcld))
      : null;
    const hasHourlyPrecip = row.apcp1.length > 0;
    const precip = hasHourlyPrecip ? average(row.apcp1) : average(row.apcp);

    entries.push({
      iso: `${date.year}-${pad(date.month)}-${pad(Number(dayText))}T${hourText}:00${offset}`,
      tempC: round1(average(row.tmp)),
      rh: round1(average(row.rh)),
      cloudPct: round1(cloud),
      precipMm: precip == null ? 0 : Math.max(0, round1(precip)),
      stepHours: hasHourlyPrecip || row.apcp.length === 0 ? 1 : 3,
      windKmh: round1(average(row.wsp)),
      gustKmh: round1(average(row.gust)),
      windDirDeg: row.wdir.length ? Math.round(average(row.wdir)) : null
    });
  }
  return entries;
}

async function fetchHourlyWindguru(spotId, tz) {
  const text = await fetchWindguruText(spotId, tz);
  const projectedDays = getProjectedDays(resolveTimeZone(tz), DEFAULT_DAYS);
  const hourlyByKey = parseWindguruRaw(text);
  if (hourlyByKey.size === 0) throw new Error('No se pudo interpretar la respuesta de Windguru');
  return toHourlyEntries(hourlyByKey, projectedDays, tz);
}

async function getForecastText(spotId, tz) {
  const key = `windguru:${spotId}:mixed:${tz}`;
  const cached = getCached(key);
  if (cached) return cached;
  const text = await fetchAndProcessWindguru(spotId, tz);
  setCached(key, text);
  return text;
}

async function getHourlyForecast(spotId, tz) {
  const key = `windguru:${spotId}:hourly:${tz}`;
  const cached = getCached(key);
  if (cached) return cached;
  const entries = await fetchHourlyWindguru(spotId, tz);
  setCached(key, entries);
  return entries;
}

module.exports = {
  getForecastText,
  getHourlyForecast,
  toHourlyEntries,
  getProjectedDays,
  toKmh,
  parseWindDirection,
  combinedCloudPct,
  parseWindguruRaw,
  aggregateByDay,
  toSyntheticWindguruText
};
