// Condition labels and emoji icons (swap the emoji here for images later).

export const STRONG_WIND_KMH = 50;
export const MODERATE_WIND_KMH = 38;

const CONDITIONS = {
  clear: { emoji: '☀️', nightEmoji: '🌙', label: 'Despejado' },
  partly: { emoji: '🌤️', nightEmoji: '☁️', label: 'Parcialmente nublado' },
  cloudy: { emoji: '☁️', nightEmoji: '☁️', label: 'Nublado' },
  drizzle: { emoji: '🌦️', nightEmoji: '🌧️', label: 'Llovizna' },
  rain: { emoji: '🌧️', nightEmoji: '🌧️', label: 'Lluvia' },
  heavyRain: { emoji: '🌧️', nightEmoji: '🌧️', label: 'Lluvia intensa' },
  snow: { emoji: '❄️', nightEmoji: '❄️', label: 'Nieve' },
  heavySnow: { emoji: '❄️', nightEmoji: '❄️', label: 'Nevada intensa' },
  windy: { emoji: '💨', nightEmoji: '💨', label: 'Viento fuerte' }
};

/**
 * @param {{cloudPct:number, precipRate:number, snowCm:number, windKmh:number, isDay:boolean}} x
 * precipRate is mm per hour, so hourly steps and daily aggregates share thresholds.
 */
export function classifyConditions({ cloudPct, precipRate = 0, snowCm = 0, windKmh = 0, isDay = true }) {
  let key;
  if (snowCm > 0) key = precipRate >= 1 ? 'heavySnow' : 'snow';
  else if (precipRate >= 4) key = 'heavyRain';
  else if (precipRate >= 0.5) key = 'rain';
  else if (precipRate >= 0.1) key = 'drizzle';
  else if (windKmh >= STRONG_WIND_KMH) key = 'windy';
  else if (cloudPct >= 80) key = 'cloudy';
  else if (cloudPct >= 35) key = 'partly';
  else key = 'clear';

  const info = CONDITIONS[key];
  return { key, label: info.label, emoji: isDay ? info.emoji : info.nightEmoji };
}

export function weatherEmoji(key, isDay = true) {
  const info = CONDITIONS[key] || CONDITIONS.cloudy;
  return isDay ? info.emoji : info.nightEmoji;
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];

export function compassLabel(deg) {
  if (!Number.isFinite(deg)) return '--';
  return COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}
