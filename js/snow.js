// Snow detection over the normalized hourly model.
// Open-Meteo reports snowfall directly (cm). Windguru does not, so snow is
// estimated from precipitation falling at near-freezing temperatures.

const FREEZING_THRESHOLD_C = 1;
const MIN_PRECIP_MM_PER_HOUR = 0.1;
const MIN_SNOWFALL_CM_PER_HOUR = 0.05;
const MAX_GAP_HOURS = 3;
const WINTER_MONTHS = [5, 6, 7, 8]; // Jun-Sep, zero-based

export function precipRateMmPerHour(entry) {
  return entry.precipMm / (entry.stepHours || 1);
}

/** Snow accumulated during the step in cm, and whether it is an estimate. */
export function snowForEntry(entry) {
  if (Number.isFinite(entry.snowCm)) {
    // Already resolved by the provider; keep its estimated flag.
    return { cm: entry.snowCm, estimated: Boolean(entry.snowEstimated) };
  }
  const isCold = Number.isFinite(entry.tempC) && entry.tempC <= FREEZING_THRESHOLD_C;
  if (isCold && precipRateMmPerHour(entry) >= MIN_PRECIP_MM_PER_HOUR) {
    // ~1 mm of water equivalent is roughly 1 cm of fresh snow.
    return { cm: entry.precipMm, estimated: true };
  }
  return { cm: 0, estimated: false };
}

export function isSnowing(entry) {
  const { cm, estimated } = snowForEntry(entry);
  const perHour = cm / (entry.stepHours || 1);
  return cm > 0 && (estimated || perHour >= MIN_SNOWFALL_CM_PER_HOUR);
}

/** Groups consecutive snowy steps (gaps up to MAX_GAP_HOURS) into windows. */
export function findSnowWindows(hourly) {
  const windows = [];
  let current = null;

  for (const entry of hourly) {
    if (!isSnowing(entry)) continue;
    const { cm, estimated } = snowForEntry(entry);
    const endTs = entry.ts + (entry.stepHours || 1) * 3600000;
    const gapHours = current ? (entry.ts - current.endTs) / 3600000 : Infinity;

    if (current && gapHours <= MAX_GAP_HOURS) {
      current.endTs = endTs;
      current.endIso = entry.iso;
      current.endStepHours = entry.stepHours || 1;
      current.totalCm += cm;
      current.estimated = current.estimated || estimated;
    } else {
      current = {
        startTs: entry.ts,
        endTs,
        startIso: entry.iso,
        endIso: entry.iso,
        endStepHours: entry.stepHours || 1,
        totalCm: cm,
        estimated
      };
      windows.push(current);
    }
  }

  return windows.map(w => ({ ...w, totalCm: Math.round(w.totalCm * 10) / 10 }));
}

export function summarizeSnow(hourly, nowMs) {
  const windows = findSnowWindows(hourly).filter(w => w.endTs > nowMs);
  const next = windows[0] || null;
  const totalCm = Math.round(windows.reduce((sum, w) => sum + w.totalCm, 0) * 10) / 10;
  return {
    windows,
    next,
    isSnowingNow: Boolean(next && next.startTs <= nowMs),
    totalCm,
    estimated: windows.some(w => w.estimated)
  };
}

export function isWinterMonth(date = new Date()) {
  return WINTER_MONTHS.includes(date.getMonth());
}
