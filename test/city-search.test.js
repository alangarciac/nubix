'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
  createMetNoService,
  parseCoordinates,
  cacheExpiry,
  MissingContactError,
  InvalidCoordinatesError
} = require('../services/metno.js');

const load = (name) => import(`../js/${name}.js`);

describe('geocoding', () => {
  const payload = {
    results: [
      { name: 'Mendoza', admin1: 'Comunidad Autónoma del País Vasco', country: 'España', country_code: 'ES', latitude: 42.9, longitude: -2.6, timezone: 'Europe/Madrid' },
      { name: 'Mendoza', admin1: 'Provincia de Mendoza', country: 'Argentina', country_code: 'AR', latitude: -32.89, longitude: -68.84, timezone: 'America/Argentina/Mendoza' }
    ]
  };

  it('normaliza los resultados y arma una etiqueta legible', async () => {
    const { normalizeGeocodingResults } = await load('geocoding');
    const [first] = normalizeGeocodingResults(payload);
    assert.strictEqual(first.label, 'Mendoza · Comunidad Autónoma del País Vasco, España');
    assert.strictEqual(first.lat, 42.9);
    assert.strictEqual(first.timezone, 'Europe/Madrid');
  });
  it('devuelve lista vacía si la API no trae resultados', async () => {
    const { normalizeGeocodingResults } = await load('geocoding');
    assert.deepStrictEqual(normalizeGeocodingResults({}), []);
    assert.deepStrictEqual(normalizeGeocodingResults(null), []);
  });
  it('pone Argentina primero sin alterar el resto del orden', async () => {
    const { normalizeGeocodingResults, prioritizeCountry } = await load('geocoding');
    const places = [...normalizeGeocodingResults(payload), { name: 'Z', countryCode: 'PA' }];
    const ordered = prioritizeCountry(places);
    assert.deepStrictEqual(ordered.map(p => p.countryCode), ['AR', 'ES', 'PA']);
  });
  it('exige al menos 2 caracteres para buscar', async () => {
    const { isSearchableQuery, searchPlaces } = await load('geocoding');
    assert.strictEqual(isSearchableQuery(' a '), false);
    assert.strictEqual(isSearchableQuery('La'), true);
    assert.deepStrictEqual(await searchPlaces('x'), []);
  });
});

describe('spots (radio de Windguru)', () => {
  it('una ciudad a más de 30 km de un spot usa Open-Meteo', async () => {
    const { resolveSourceForCoordinates } = await load('spots');
    // Quilmes is ~45 km from La Plata: close, but another town.
    assert.strictEqual(resolveSourceForCoordinates(-34.72, -58.25).provider, 'openmeteo');
    // Berisso is ~8 km from La Plata.
    assert.strictEqual(resolveSourceForCoordinates(-34.87, -57.88).provider, 'windguru');
  });
});

describe('location-store', () => {
  it('migra los formatos viejos y descarta valores inválidos', async () => {
    const { parseStoredLocation } = await load('location-store');
    assert.strictEqual(parseStoredLocation('geo').kind, 'geo');
    assert.strictEqual(parseStoredLocation('spot:bariloche').name, 'Bariloche');
    assert.strictEqual(parseStoredLocation('spot:no-existe'), null);
    assert.strictEqual(parseStoredLocation('{rota'), null);
    assert.strictEqual(parseStoredLocation(null), null);
    assert.strictEqual(parseStoredLocation(JSON.stringify({ kind: 'place', name: 'X', lat: 200, lon: 0 })), null);
  });
  it('guarda y recupera una ciudad buscada', async () => {
    const { parseStoredLocation, placeLocation } = await load('location-store');
    const place = placeLocation({ name: 'Ushuaia', label: 'Ushuaia · Tierra del Fuego, Argentina', lat: -54.8, lon: -68.3, timezone: 'America/Argentina/Ushuaia' });
    assert.deepStrictEqual(parseStoredLocation(JSON.stringify(place)), place);
  });
  it('las recientes no repiten, ponen la última primero y tienen tope', async () => {
    const { addRecentPlace, placeLocation, MAX_RECENT_PLACES } = await load('location-store');
    const make = i => placeLocation({ name: `C${i}`, lat: i, lon: i });
    let recent = [];
    for (let i = 1; i <= MAX_RECENT_PLACES + 2; i++) recent = addRecentPlace(recent, make(i));
    assert.strictEqual(recent.length, MAX_RECENT_PLACES);
    assert.strictEqual(recent[0].name, `C${MAX_RECENT_PLACES + 2}`);
    recent = addRecentPlace(recent, make(MAX_RECENT_PLACES));
    assert.strictEqual(recent[0].name, `C${MAX_RECENT_PLACES}`);
    assert.strictEqual(new Set(recent.map(p => p.name)).size, recent.length);
  });
});

describe('timezone', () => {
  it('localParts convierte UTC a la hora local de cada zona', async () => {
    const { localParts } = await load('timezone');
    const ts = Date.parse('2026-12-24T02:30:00Z');
    assert.deepStrictEqual(localParts(ts, 'America/Argentina/Buenos_Aires'), { dateKey: '2026-12-23', localHour: 23 });
    assert.deepStrictEqual(localParts(ts, 'Asia/Tokyo'), { dateKey: '2026-12-24', localHour: 11 });
    assert.deepStrictEqual(localParts(ts, 'UTC'), { dateKey: '2026-12-24', localHour: 2 });
  });
});

describe('providers/metno', () => {
  const payload = {
    properties: {
      timeseries: [
        {
          time: '2026-07-10T15:00:00Z',
          data: {
            instant: { details: { air_temperature: -1, relative_humidity: 90, cloud_area_fraction: 100, wind_speed: 5, wind_speed_of_gust: 10, wind_from_direction: 270 } },
            next_1_hours: { summary: { symbol_code: 'snow' }, details: { precipitation_amount: 1.5 } }
          }
        },
        {
          time: '2026-07-10T18:00:00Z',
          data: {
            instant: { details: { air_temperature: 12, relative_humidity: 60, cloud_area_fraction: 10, wind_speed: 2 } },
            next_6_hours: { summary: { symbol_code: 'clearsky_day' }, details: { precipitation_amount: 0 } }
          }
        }
      ]
    }
  };

  it('convierte unidades, hora local y paso de cada entrada', async () => {
    const { normalizeMetNo } = await load('providers/metno');
    const [snowy, clear] = normalizeMetNo(payload, 'America/Argentina/Buenos_Aires');
    assert.strictEqual(snowy.windKmh, 18);
    assert.strictEqual(snowy.gustKmh, 36);
    assert.strictEqual(snowy.localHour, 12);
    assert.strictEqual(snowy.dateKey, '2026-07-10');
    assert.strictEqual(snowy.iso, '2026-07-10T12:00');
    assert.strictEqual(snowy.stepHours, 1);
    assert.strictEqual(clear.stepHours, 6);
    assert.strictEqual(clear.gustKmh, null);
  });
  it('marca nieve estimada cuando el símbolo es de nieve', async () => {
    const { normalizeMetNo } = await load('providers/metno');
    const [snowy, clear] = normalizeMetNo(payload, 'UTC');
    assert.strictEqual(snowy.snowCm, 1.5);
    assert.strictEqual(snowy.snowEstimated, true);
    assert.strictEqual(clear.snowCm, 0);
  });
});

describe('providers/index (cadena de respaldo)', () => {
  const source = { provider: 'windguru', spot: { windguruSpotId: '1' }, lat: 1, lon: 2, timezone: 'UTC' };
  const ok = name => async () => [{ from: name }];
  const fail = async () => { throw new Error('boom'); };

  it('usa Windguru si responde', async () => {
    const { fetchForecastWithFallback } = await load('providers/index');
    const result = await fetchForecastWithFallback(source, { windguru: ok('wg'), openmeteo: ok('om'), metno: ok('mn') });
    assert.strictEqual(result.usedProvider, 'windguru');
    assert.strictEqual(result.fallbackReason, null);
  });
  it('si Windguru falla cae a Open-Meteo e informa el motivo', async () => {
    const { fetchForecastWithFallback } = await load('providers/index');
    const result = await fetchForecastWithFallback(source, { windguru: fail, openmeteo: ok('om'), metno: ok('mn') });
    assert.strictEqual(result.usedProvider, 'openmeteo');
    assert.strictEqual(result.fallbackReason, 'Windguru no respondió');
  });
  it('si Windguru y Open-Meteo fallan llega a MET Norway', async () => {
    const { fetchForecastWithFallback } = await load('providers/index');
    const result = await fetchForecastWithFallback(source, { windguru: fail, openmeteo: fail, metno: ok('mn') });
    assert.strictEqual(result.usedProvider, 'metno');
    assert.strictEqual(result.fallbackReason, 'Windguru no respondió');
  });
  it('Open-Meteo como fuente salta directo a MET Norway y nunca prueba Windguru', async () => {
    const { fetchForecastWithFallback } = await load('providers/index');
    let windguruCalls = 0;
    const result = await fetchForecastWithFallback(
      { ...source, provider: 'openmeteo' },
      { windguru: async () => { windguruCalls++; return [{}]; }, openmeteo: fail, metno: ok('mn') }
    );
    assert.strictEqual(result.usedProvider, 'metno');
    assert.strictEqual(result.fallbackReason, 'Open-Meteo no respondió');
    assert.strictEqual(windguruCalls, 0);
  });
  it('trata una respuesta vacía como fallo', async () => {
    const { fetchForecastWithFallback } = await load('providers/index');
    const result = await fetchForecastWithFallback(source, { windguru: async () => [], openmeteo: ok('om'), metno: ok('mn') });
    assert.strictEqual(result.usedProvider, 'openmeteo');
  });
  it('si todas fallan lanza un error claro con el detalle', async () => {
    const { fetchForecastWithFallback } = await load('providers/index');
    await assert.rejects(
      fetchForecastWithFallback(source, { windguru: fail, openmeteo: fail, metno: fail }),
      error => /ninguna fuente/.test(error.message) && error.failures.length === 3
    );
  });
});

describe('services/metno', () => {
  const fakeResponse = (expires) => ({
    ok: true,
    status: 200,
    headers: { get: name => (name === 'expires' ? expires : null) },
    json: async () => ({ properties: { timeseries: [] } })
  });

  it('valida y redondea coordenadas', () => {
    assert.deepStrictEqual(parseCoordinates('-34.921456', '-57.95449'), { lat: -34.9215, lon: -57.9545 });
    for (const [lat, lon] of [[undefined, '1'], ['abc', '1'], ['91', '0'], ['0', '181'], ['', '1']]) {
      assert.throws(() => parseCoordinates(lat, lon), InvalidCoordinatesError, `${lat},${lon}`);
    }
  });
  it('la caché dura al menos 10 minutos aunque Expires sea más corto', () => {
    const now = 1_000_000;
    assert.strictEqual(cacheExpiry(new Date(now + 60_000).toUTCString(), now), now + 10 * 60 * 1000);
    const later = new Date(now + 3_600_000).toUTCString();
    assert.strictEqual(cacheExpiry(later, now), Date.parse(later));
    assert.strictEqual(cacheExpiry(undefined, now), now + 10 * 60 * 1000);
  });
  it('rechaza si falta NUBIX_CONTACT y no llama al upstream', async () => {
    let calls = 0;
    const service = createMetNoService({ getContact: () => '', fetchImpl: async () => { calls++; return fakeResponse(); } });
    await assert.rejects(service.getForecast('1', '2'), MissingContactError);
    assert.strictEqual(calls, 0);
  });
  it('envía User-Agent con el contacto y cachea por coordenadas', async () => {
    const seen = [];
    let clock = 0;
    const service = createMetNoService({
      getContact: () => 'ops@example.com',
      now: () => clock,
      fetchImpl: async (url, options) => { seen.push({ url, ua: options.headers['User-Agent'] }); return fakeResponse(); }
    });
    await service.getForecast('-34.9', '-57.9');
    await service.getForecast('-34.90001', '-57.9');
    assert.strictEqual(seen.length, 1);
    assert.match(seen[0].ua, /^Nubix\/1\.0 \(ops@example\.com\)$/);
    assert.match(seen[0].url, /lat=-34\.9&lon=-57\.9$/);
    clock = 11 * 60 * 1000;
    await service.getForecast('-34.9', '-57.9');
    assert.strictEqual(seen.length, 2);
  });
  it('propaga un error si MET Norway no responde bien', async () => {
    const service = createMetNoService({ getContact: () => 'x@y.z', fetchImpl: async () => ({ ok: false, status: 429, headers: { get: () => null } }) });
    await assert.rejects(service.getForecast('1', '2'), /429/);
  });
});

describe('source', () => {
  it('un spot conocido usa Windguru y conserva sus coordenadas para el respaldo', async () => {
    const { buildSource } = await load('source');
    const { SPOTS } = await load('spots');
    const bariloche = SPOTS.find(s => s.id === 'bariloche');
    const source = buildSource({ kind: 'spot', ...bariloche }, undefined, 'UTC');
    assert.strictEqual(source.provider, 'windguru');
    assert.strictEqual(source.lat, bariloche.lat);
    assert.strictEqual(source.timezone, 'America/Argentina/Buenos_Aires');
  });
  it('una ciudad lejana de los spots usa Open-Meteo con su propia zona horaria', async () => {
    const { buildSource } = await load('source');
    const source = buildSource({ kind: 'place', name: 'Madrid', lat: 40.4, lon: -3.7, timezone: 'Europe/Madrid' }, undefined, 'UTC');
    assert.deepStrictEqual(source, { provider: 'openmeteo', lat: 40.4, lon: -3.7, timezone: 'Europe/Madrid' });
  });
  it('la ubicación del dispositivo usa las coordenadas recibidas y la zona del navegador', async () => {
    const { buildSource } = await load('source');
    const source = buildSource({ kind: 'geo' }, { lat: -32.89, lon: -68.84 }, 'America/Argentina/Mendoza');
    assert.strictEqual(source.provider, 'openmeteo');
    assert.strictEqual(source.timezone, 'America/Argentina/Mendoza');
  });
  it('describe la fuente usada y avisa cuando llega a menos días', async () => {
    const { describeProvider, sourceHorizonNote } = await load('source');
    const source = { provider: 'windguru', spot: { name: 'Bariloche' }, distanceKm: 12.4 };
    assert.strictEqual(describeProvider(source, 'windguru'), 'Windguru · spot Bariloche (a\u00a012\u00a0km)');
    assert.strictEqual(describeProvider({ ...source, distanceKm: 0 }, 'windguru'), 'Windguru · spot Bariloche');
    assert.strictEqual(describeProvider(source, 'metno'), 'MET Norway (reserva)');
    assert.strictEqual(sourceHorizonNote(10, 14, 'metno'), 'MET Norway llega a 10 días.');
    assert.strictEqual(sourceHorizonNote(14, 14, 'windguru'), '');
  });
});

describe('scripts/windguru-spot', () => {
  const { formatSpotEntry, slugify } = require('../scripts/windguru-spot.js');
  const payload = { spots: { 64141: { spotname: "Bariloche", lat: -41.1281, lon: -71.348028, tzid: 'America/Argentina/Mendoza' } } };

  it('arma la entrada lista para pegar en js/spots.js', () => {
    assert.strictEqual(
      formatSpotEntry(payload, '64141'),
      "  { id: 'bariloche', name: 'Bariloche', lat: -41.1281, lon: -71.348028, windguruSpotId: '64141', timezone: 'America/Argentina/Mendoza' }"
    );
  });
  it('falla con un mensaje claro si el spot no existe', () => {
    assert.throws(() => formatSpotEntry({ spots: {} }, '1'), /does not know spot 1/);
    assert.throws(() => formatSpotEntry(null, '1'), /does not know spot 1/);
  });
  it('slugify quita tildes y símbolos', () => {
    assert.strictEqual(slugify('San Martín de los Andes!'), 'san-martin-de-los-andes');
  });
});
