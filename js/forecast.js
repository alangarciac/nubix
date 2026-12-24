// Derives current conditions, the upcoming hours and daily summaries from the
// normalized hourly model shared by both providers.
import { classifyConditions, STRONG_WIND_KMH } from './weather.js';
import { precipRateMmPerHour } from './snow.js';

const HOURS_AHEAD = 36;
const HOUR_MS = 3600000;

function sum(values) {
  return values.reduce((a, b) => a + b, 0);
}

function mean(values) {
  return values.length ? sum(values) / values.length : null;
}

function round1(value) {
  return value === null ? null : Math.round(value * 10) / 10;
}

export function conditionsFor(entry) {
  return classifyConditions({
    cloudPct: entry.cloudPct,
    precipRate: precipRateMmPerHour(entry),
    snowCm: entry.snowCm,
    windKmh: entry.windKmh,
    isDay: entry.isDay
  });
}

/** Latest entry not after `nowMs`; falls back to the first one. */
export function pickCurrent(hourly, nowMs) {
  let current = hourly[0] || null;
  for (const entry of hourly) {
    if (entry.ts > nowMs) break;
    current = entry;
  }
  return current;
}

export function upcomingHours(hourly, nowMs, hoursAhead = HOURS_AHEAD) {
  const from = nowMs - HOUR_MS;
  const to = nowMs + hoursAhead * HOUR_MS;
  return hourly.filter(entry => entry.ts >= from && entry.ts <= to);
}

function dominantDirection(entries) {
  let x = 0;
  let y = 0;
  for (const e of entries) {
    if (!Number.isFinite(e.windDirDeg) || !Number.isFinite(e.windKmh)) continue;
    const rad = (e.windDirDeg * Math.PI) / 180;
    x += e.windKmh * Math.cos(rad);
    y += e.windKmh * Math.sin(rad);
  }
  if (x === 0 && y === 0) return null;
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

export function summarizeDay(dateKey, entries) {
  const temps = entries.map(e => e.tempC).filter(Number.isFinite);
  const precipMm = sum(entries.map(e => e.precipMm));
  const snowCm = sum(entries.map(e => e.snowCm || 0));
  const winds = entries.map(e => e.windKmh).filter(Number.isFinite);
  const gusts = entries.map(e => e.gustKmh).filter(Number.isFinite);
  const daytime = entries.filter(e => e.isDay);
  const cloudPct = mean((daytime.length ? daytime : entries).map(e => e.cloudPct));
  const hoursCovered = sum(entries.map(e => e.stepHours || 1));
  const windAvg = mean(winds);
  const windPeak = entries.reduce(
    (best, e) => (Number.isFinite(e.windKmh) && (!best || e.windKmh > best.windKmh) ? e : best),
    null
  );

  const conditions = classifyConditions({
    cloudPct: cloudPct ?? 50,
    // A day is "rainy" by its total, not by its average hourly rate.
    precipRate: precipMm >= 5 ? 4 : precipMm >= 1 ? 0.5 : precipMm >= 0.3 ? 0.1 : 0,
    snowCm: snowCm >= 0.2 ? snowCm : 0,
    windKmh: Math.max(...winds, 0) >= STRONG_WIND_KMH ? Math.max(...winds) : (windAvg ?? 0),
    isDay: true
  });

  return {
    dateKey,
    maxC: temps.length ? Math.max(...temps) : null,
    minC: temps.length ? Math.min(...temps) : null,
    precipMm: round1(precipMm),
    snowCm: round1(snowCm),
    snowEstimated: entries.some(e => e.snowEstimated && e.snowCm > 0),
    windAvgKmh: round1(windAvg),
    windMaxKmh: windPeak ? Math.round(windPeak.windKmh) : null,
    windPeakHour: windPeak ? windPeak.localHour : null,
    gustMaxKmh: gusts.length ? Math.round(Math.max(...gusts)) : null,
    windDirDeg: dominantDirection(entries),
    rhAvg: round1(mean(entries.map(e => e.rh).filter(Number.isFinite))),
    cloudPct: round1(cloudPct),
    hoursCovered,
    conditions
  };
}

export function buildDaily(hourly, startDateKey, days) {
  const byDay = new Map();
  for (const entry of hourly) {
    if (entry.dateKey < startDateKey) continue;
    if (!byDay.has(entry.dateKey)) byDay.set(entry.dateKey, []);
    byDay.get(entry.dateKey).push(entry);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(0, days)
    .map(([dateKey, entries]) => summarizeDay(dateKey, entries));
}

/** What the rest of today looks like, for the outfit's "later" hints. */
export function restOfDay(hourly, current) {
  const rest = hourly.filter(e => e.dateKey === current.dateKey && e.ts > current.ts);
  const feels = rest.map(e => e.feelsC).filter(Number.isFinite);
  return {
    rainLater: rest.some(e => precipRateMmPerHour(e) >= 0.3 && !(e.snowCm > 0)),
    snowLater: rest.some(e => e.snowCm > 0),
    coldestFeelsC: feels.length ? Math.min(...feels) : undefined
  };
}

/** Day with the strongest sustained wind (ties broken by gusts); null if no wind data. */
export function windiestDay(daily) {
  let best = null;
  for (const day of daily) {
    if (!Number.isFinite(day.windMaxKmh)) continue;
    const score = day.windMaxKmh * 1000 + (day.gustMaxKmh || 0);
    if (!best || score > best.score) best = { day, score };
  }
  return best ? best.day : null;
}

export function buildForecast(hourly, nowMs, days) {
  const current = pickCurrent(hourly, nowMs);
  if (!current) throw new Error('El pronóstico no tiene datos.');
  return {
    current,
    currentConditions: conditionsFor(current),
    later: restOfDay(hourly, current),
    upcoming: upcomingHours(hourly, nowMs),
    daily: buildDaily(hourly, current.dateKey, days)
  };
}
