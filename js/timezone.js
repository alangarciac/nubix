// Wall-clock helpers for a given IANA time zone (used when a provider only
// gives UTC timestamps, like MET Norway).

const DAY_START_HOUR = 7;
const DAY_END_HOUR = 20;

const formatters = new Map();

function formatterFor(timeZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23'
    }));
  }
  return formatters.get(timeZone);
}

/** `{ dateKey: 'YYYY-MM-DD', localHour: 0-23 }` for a UTC timestamp in `timeZone`. */
export function localParts(ts, timeZone) {
  const parts = Object.fromEntries(
    formatterFor(timeZone).formatToParts(new Date(ts)).map(p => [p.type, p.value])
  );
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    localHour: Number(parts.hour)
  };
}

/** Rough daylight check; providers without `is_day` use it. */
export const isDaylightHour = localHour => localHour >= DAY_START_HOUR && localHour < DAY_END_HOUR;

export function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch (error) {
    return 'UTC';
  }
}
