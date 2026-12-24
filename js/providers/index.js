// Tries the preferred provider first and falls back down the chain:
//   Windguru -> Open-Meteo -> MET Norway   (Open-Meteo skips straight to MET Norway)
import { fetchWindguru } from './windguru.js';
import { fetchOpenMeteo } from './openmeteo.js';
import { fetchMetNo } from './metno.js';

export const PROVIDER_LABELS = {
  windguru: 'Windguru',
  openmeteo: 'Open-Meteo',
  metno: 'MET Norway'
};

const CHAINS = {
  windguru: ['windguru', 'openmeteo', 'metno'],
  openmeteo: ['openmeteo', 'metno']
};

const defaultFetchers = {
  windguru: source => fetchWindguru(source.spot.windguruSpotId),
  openmeteo: source => fetchOpenMeteo(source.lat, source.lon),
  metno: source => fetchMetNo(source.lat, source.lon, source.timezone)
};

/**
 * @param {{provider:'windguru'|'openmeteo', spot?:object, lat:number, lon:number, timezone:string}} source
 * @returns {Promise<{hourly:object[], usedProvider:string, fallbackReason:string|null}>}
 */
export async function fetchForecastWithFallback(source, fetchers = defaultFetchers) {
  const chain = CHAINS[source.provider] || CHAINS.openmeteo;
  const failures = [];

  for (const provider of chain) {
    try {
      const hourly = await fetchers[provider](source);
      if (!Array.isArray(hourly) || hourly.length === 0) throw new Error('empty forecast');
      const fallbackReason = failures.length
        ? `${PROVIDER_LABELS[failures[0].provider]} no respondió`
        : null;
      return { hourly, usedProvider: provider, fallbackReason };
    } catch (error) {
      failures.push({ provider, error });
    }
  }

  const failure = new Error('No se pudo obtener el pronóstico de ninguna fuente. Probá de nuevo en unos minutos.');
  failure.failures = failures;
  throw failure;
}
