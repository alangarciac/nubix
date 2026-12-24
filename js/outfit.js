// Outfit suggestion: pure rules over current conditions, no DOM.

const WIND_CHILL_MAX_TEMP_C = 10;
const WIND_CHILL_MIN_KMH = 4.8;

/** Canadian wind chill index; below its validity range the air temp is used. */
export function feelsLike(tempC, windKmh) {
  if (!Number.isFinite(tempC)) return null;
  if (!Number.isFinite(windKmh) || tempC > WIND_CHILL_MAX_TEMP_C || windKmh < WIND_CHILL_MIN_KMH) {
    return tempC;
  }
  const v = windKmh ** 0.16;
  const chill = 13.12 + 0.6215 * tempC - 11.37 * v + 0.3965 * tempC * v;
  return Math.round(chill * 10) / 10;
}

const LAYERS_BY_FEELS = [
  { max: 0, items: ['abrigo-pesado', 'gorro-guantes', 'bufanda'], headline: 'Hace mucho frío: abrigate bien' },
  { max: 8, items: ['abrigo-pesado', 'gorro-guantes'], headline: 'Frío: llevá abrigo grueso' },
  { max: 14, items: ['campera', 'buzo'], headline: 'Fresco: campera y buzo' },
  { max: 19, items: ['buzo'], headline: 'Templado: un buzo alcanza' },
  { max: 25, items: ['remera'], headline: 'Agradable: ropa liviana' },
  { max: Infinity, items: ['remera', 'short'], headline: 'Calor: ropa fresca y mucha agua' }
];

const STRONG_WIND_KMH = 40;
const SUNNY_CLOUD_PCT = 40;
const SUN_PROTECTION_MIN_C = 18;
const HOT_C = 28;

/**
 * @param {{tempC:number, windKmh:number, precipMm:number, snowCm:number,
 *          cloudPct:number, isDay:boolean}} now
 * @param {{rainLater?:boolean, snowLater?:boolean, coldestFeelsC?:number}} [later]
 *        what is coming during the rest of the day
 */
export function suggestOutfit(now, later = {}) {
  const feelsC = feelsLike(now.tempC, now.windKmh);
  if (feelsC === null) return { feelsC: null, items: [], headline: 'Sin datos para sugerir atuendo', tips: [] };

  const base = LAYERS_BY_FEELS.find(layer => feelsC <= layer.max);
  const items = [...base.items];
  const tips = [];

  const raining = now.precipMm > 0.2 && !(now.snowCm > 0);
  const snowing = now.snowCm > 0;
  if (snowing) {
    items.push('botas');
    tips.push('Está nevando: calzado impermeable y abrigado.');
  } else if (raining) {
    items.push(feelsC <= 14 ? 'impermeable' : 'paraguas');
    tips.push('Está lloviendo: no salgas sin algo impermeable.');
  } else if (later.snowLater) {
    items.push('botas');
    tips.push('Hoy se espera nieve más tarde.');
  } else if (later.rainLater) {
    items.push('paraguas');
    tips.push('Más tarde se espera lluvia: llevá paraguas.');
  }

  if (now.windKmh >= STRONG_WIND_KMH && !items.includes('abrigo-pesado')) {
    items.push('cortaviento');
    tips.push('Viento fuerte: una capa cortaviento ayuda.');
  }

  const sunny = now.isDay && now.cloudPct <= SUNNY_CLOUD_PCT && !raining && !snowing;
  if (sunny && now.tempC >= SUN_PROTECTION_MIN_C) items.push('lentes-sol');
  if (sunny && now.tempC >= HOT_C) items.push('gorra');

  if (Number.isFinite(later.coldestFeelsC) && later.coldestFeelsC <= feelsC - 6 && !items.includes('abrigo-pesado')) {
    tips.push(`Más tarde baja a ${Math.round(later.coldestFeelsC)}°: llevá una capa extra.`);
  }

  return { feelsC, items: [...new Set(items)], headline: base.headline, tips };
}
