import { compassLabel } from './weather.js';

const DAY_FORMAT = new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const LONG_DAY_FORMAT = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

const capitalize = text => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

function dateFromKey(dateKey) {
  return new Date(`${dateKey}T00:00:00Z`);
}

export function shiftDateKey(dateKey, days) {
  const d = dateFromKey(dateKey);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function shortDay(dateKey) {
  return capitalize(DAY_FORMAT.format(dateFromKey(dateKey)).replace('.', ''));
}

export function longDay(dateKey) {
  return capitalize(LONG_DAY_FORMAT.format(dateFromKey(dateKey)));
}

/** "Hoy" / "Mañana" relative to the spot's own today, otherwise "Vie 26". */
export function relativeDay(dateKey, todayKey) {
  if (dateKey === todayKey) return 'Hoy';
  if (dateKey === shiftDateKey(todayKey, 1)) return 'Mañana';
  return shortDay(dateKey);
}

export const hourLabel = localHour => `${String(localHour % 24).padStart(2, '0')}h`;

export const degrees = value => (Number.isFinite(value) ? `${Math.round(value)}°` : '--');

export function windText(speedKmh, dirDeg) {
  if (!Number.isFinite(speedKmh)) return '--';
  const dir = compassLabel(dirDeg);
  return `${Math.round(speedKmh)} km/h${dir === '--' ? '' : ` ${dir}`}`;
}

export function amount(value, unit) {
  return `${(Math.round(value * 10) / 10).toString().replace('.', ',')} ${unit}`;
}
