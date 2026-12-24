'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');

const load = (name) => import(`../js/${name}.js`);

const HOUR = 3600000;
const hour = (i, overrides = {}) => ({
  iso: `2026-07-10T${String(i).padStart(2, '0')}:00-03:00`,
  ts: Date.parse('2026-07-10T00:00:00-03:00') + i * HOUR,
  dateKey: '2026-07-10',
  localHour: i,
  isDay: i >= 7 && i < 20,
  tempC: 5, feelsC: 5, rh: 80, cloudPct: 50, precipMm: 0, stepHours: 1,
  windKmh: 10, gustKmh: 20, windDirDeg: 270, snowCm: 0, snowEstimated: false,
  ...overrides
});

describe('spots', () => {
  it('usa Windguru cuando el spot está cerca', async () => {
    const { resolveSourceForCoordinates } = await load('spots');
    const result = resolveSourceForCoordinates(-41.15, -71.3);
    assert.strictEqual(result.provider, 'windguru');
    assert.strictEqual(result.spot.windguruSpotId, '64141');
  });
  it('cae a Open-Meteo cuando no hay spot cerca (Mendoza)', async () => {
    const { resolveSourceForCoordinates } = await load('spots');
    const result = resolveSourceForCoordinates(-32.89, -68.84);
    assert.strictEqual(result.provider, 'openmeteo');
    assert.strictEqual(result.lat, -32.89);
  });
});

describe('snow', () => {
  it('estima nieve con precipitación y temperatura bajo cero (Windguru)', async () => {
    const { snowForEntry } = await load('snow');
    const snow = snowForEntry(hour(3, { tempC: -1, precipMm: 1.2, snowCm: null }));
    assert.deepStrictEqual(snow, { cm: 1.2, estimated: true });
  });
  it('no estima nieve si hace calor aunque llueva', async () => {
    const { snowForEntry } = await load('snow');
    assert.strictEqual(snowForEntry(hour(3, { tempC: 8, precipMm: 3, snowCm: null })).cm, 0);
  });
  it('usa el dato directo de Open-Meteo sin marcarlo como estimado', async () => {
    const { snowForEntry } = await load('snow');
    assert.deepStrictEqual(snowForEntry(hour(3, { snowCm: 0.8 })), { cm: 0.8, estimated: false });
  });
  it('agrupa pasos consecutivos en una ventana y resume la próxima nevada', async () => {
    const { findSnowWindows, summarizeSnow } = await load('snow');
    const series = [
      hour(1), hour(2, { snowCm: 0.5 }), hour(3, { snowCm: 1 }), hour(4, { snowCm: 0.5 }),
      hour(5), hour(6), hour(7), hour(8), hour(9), hour(10), hour(11, { snowCm: 2 })
    ];
    const windows = findSnowWindows(series);
    assert.strictEqual(windows.length, 2);
    assert.strictEqual(windows[0].totalCm, 2);
    const summary = summarizeSnow(series, series[0].ts);
    assert.strictEqual(summary.next.startIso, series[1].iso);
    assert.strictEqual(summary.totalCm, 4);
    assert.strictEqual(summary.isSnowingNow, false);
  });
  it('propaga la marca de estimado de Windguru a la ventana', async () => {
    const { findSnowWindows } = await load('snow');
    const windows = findSnowWindows([hour(3, { snowCm: 1, snowEstimated: true, precipMm: 1 })]);
    assert.strictEqual(windows[0].estimated, true);
  });
  it('devuelve resumen vacío sin nevadas', async () => {
    const { summarizeSnow } = await load('snow');
    const summary = summarizeSnow([hour(1), hour(2)], 0);
    assert.strictEqual(summary.next, null);
    assert.strictEqual(summary.windows.length, 0);
  });
});

describe('outfit', () => {
  it('feelsLike aplica wind chill solo con frío y viento', async () => {
    const { feelsLike } = await load('outfit');
    assert.ok(feelsLike(0, 30) < -4);
    assert.strictEqual(feelsLike(20, 30), 20);
    assert.strictEqual(feelsLike(5, 2), 5);
    assert.strictEqual(feelsLike(null, 10), null);
  });
  it('sugiere abrigo pesado con mucho frío y botas si nieva', async () => {
    const { suggestOutfit } = await load('outfit');
    const result = suggestOutfit({ tempC: -2, windKmh: 5, precipMm: 1, snowCm: 1, cloudPct: 100, isDay: true });
    assert.ok(result.items.includes('abrigo-pesado'));
    assert.ok(result.items.includes('gorro-guantes'));
    assert.ok(result.items.includes('botas'));
  });
  it('sugiere ropa liviana, lentes y gorra con calor y sol', async () => {
    const { suggestOutfit } = await load('outfit');
    const result = suggestOutfit({ tempC: 32, windKmh: 5, precipMm: 0, snowCm: 0, cloudPct: 5, isDay: true });
    assert.deepStrictEqual(result.items, ['remera', 'short', 'lentes-sol', 'gorra']);
  });
  it('avisa de lluvia posterior con paraguas', async () => {
    const { suggestOutfit } = await load('outfit');
    const result = suggestOutfit(
      { tempC: 22, windKmh: 5, precipMm: 0, snowCm: 0, cloudPct: 90, isDay: true },
      { rainLater: true }
    );
    assert.ok(result.items.includes('paraguas'));
  });
  it('outfitAsset cae a emoji y apunta a la imagen futura', async () => {
    const { outfitAsset } = await load('outfit-assets');
    const asset = outfitAsset('campera');
    assert.strictEqual(asset.img, 'assets/outfits/campera.png');
    assert.ok(asset.emoji);
  });
});

describe('forecast', () => {
  it('pickCurrent elige la última hora que no es futura', async () => {
    const { pickCurrent } = await load('forecast');
    const series = [hour(1), hour(2), hour(3)];
    assert.strictEqual(pickCurrent(series, series[1].ts + 10 * 60000).localHour, 2);
    assert.strictEqual(pickCurrent(series, 0).localHour, 1);
  });
  it('resume el día con máx/mín, precipitación y nieve', async () => {
    const { summarizeDay } = await load('forecast');
    const day = summarizeDay('2026-07-10', [
      hour(2, { tempC: -3, precipMm: 2, snowCm: 2, snowEstimated: true }),
      hour(14, { tempC: 4 })
    ]);
    assert.strictEqual(day.minC, -3);
    assert.strictEqual(day.maxC, 4);
    assert.strictEqual(day.precipMm, 2);
    assert.strictEqual(day.conditions.key, 'snow');
    assert.strictEqual(day.snowEstimated, true);
  });
  it('buildDaily limita la cantidad de días y ordena por fecha', async () => {
    const { buildDaily } = await load('forecast');
    const entries = ['2026-07-12', '2026-07-10', '2026-07-11'].map(d => hour(12, { dateKey: d }));
    const daily = buildDaily(entries, '2026-07-10', 2);
    assert.deepStrictEqual(daily.map(d => d.dateKey), ['2026-07-10', '2026-07-11']);
  });
});

describe('providers', () => {
  it('normaliza Open-Meteo a timestamps UTC reales', async () => {
    const { normalizeOpenMeteo } = await load('providers/openmeteo');
    const [entry] = normalizeOpenMeteo({
      utc_offset_seconds: -10800,
      hourly: {
        time: ['2026-07-10T09:00'], is_day: [1], temperature_2m: [3], apparent_temperature: [0],
        relative_humidity_2m: [80], cloud_cover: [90], precipitation: [0.4], snowfall: [0.3],
        wind_speed_10m: [12], wind_gusts_10m: [25], wind_direction_10m: [200]
      }
    });
    assert.strictEqual(entry.ts, Date.parse('2026-07-10T09:00:00-03:00'));
    assert.strictEqual(entry.snowCm, 0.3);
    assert.strictEqual(entry.dateKey, '2026-07-10');
  });
  it('normaliza Windguru estimando nieve en frío', async () => {
    const { normalizeWindguru } = await load('providers/windguru');
    const [entry] = normalizeWindguru({
      hourly: [{
        iso: '2026-07-10T03:00-03:00', tempC: -1, rh: 90, cloudPct: 100, precipMm: 1,
        stepHours: 1, windKmh: 10, gustKmh: 20, windDirDeg: 270
      }]
    });
    assert.strictEqual(entry.snowCm, 1);
    assert.strictEqual(entry.snowEstimated, true);
    assert.strictEqual(entry.isDay, false);
  });
});
