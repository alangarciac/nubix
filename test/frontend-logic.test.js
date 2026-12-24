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

describe('winter detection', () => {
  it('hemisferio sur: invierno de junio a septiembre', async () => {
    const { isWinterAt } = await load('snow');
    const bariloche = -41.13;
    for (const m of ['06', '07', '08', '09']) assert.strictEqual(isWinterAt(`2026-${m}-15`, bariloche), true, m);
    for (const m of ['10', '11', '12', '01', '03', '05']) assert.strictEqual(isWinterAt(`2026-${m}-15`, bariloche), false, m);
  });
  it('hemisferio norte: invierno de diciembre a marzo', async () => {
    const { isWinterAt } = await load('snow');
    assert.strictEqual(isWinterAt('2026-12-24', 40.4), true);
    assert.strictEqual(isWinterAt('2027-02-01', 40.4), true);
    assert.strictEqual(isWinterAt('2026-07-10', 40.4), false);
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

describe('weather', () => {
  it('clasifica condiciones por prioridad: nieve > lluvia > viento > nubes', async () => {
    const { classifyConditions } = await load('weather');
    const base = { cloudPct: 10, precipRate: 0, snowCm: 0, windKmh: 5, isDay: true };
    assert.strictEqual(classifyConditions(base).key, 'clear');
    assert.strictEqual(classifyConditions({ ...base, cloudPct: 60 }).key, 'partly');
    assert.strictEqual(classifyConditions({ ...base, cloudPct: 95 }).key, 'cloudy');
    assert.strictEqual(classifyConditions({ ...base, precipRate: 0.2 }).key, 'drizzle');
    assert.strictEqual(classifyConditions({ ...base, precipRate: 1 }).key, 'rain');
    assert.strictEqual(classifyConditions({ ...base, precipRate: 5 }).key, 'heavyRain');
    assert.strictEqual(classifyConditions({ ...base, windKmh: 60 }).key, 'windy');
    assert.strictEqual(classifyConditions({ ...base, precipRate: 1, snowCm: 1 }).key, 'heavySnow');
    assert.strictEqual(classifyConditions({ ...base, precipRate: 0.3, snowCm: 1, windKmh: 80 }).key, 'snow');
  });
  it('usa icono nocturno cuando no es de día', async () => {
    const { classifyConditions } = await load('weather');
    const night = classifyConditions({ cloudPct: 0, precipRate: 0, snowCm: 0, windKmh: 0, isDay: false });
    assert.strictEqual(night.emoji, '🌙');
  });
  it('compassLabel normaliza grados y maneja valores inválidos', async () => {
    const { compassLabel } = await load('weather');
    assert.strictEqual(compassLabel(0), 'N');
    assert.strictEqual(compassLabel(360), 'N');
    assert.strictEqual(compassLabel(-90), 'O');
    assert.strictEqual(compassLabel(293), 'ONO');
    assert.strictEqual(compassLabel(null), '--');
  });
});

describe('wind', () => {
  it('windLevel usa umbrales Beaufort y maneja valores inválidos', async () => {
    const { windLevel, isStrongWind } = await load('weather');
    assert.strictEqual(windLevel(5).key, 'calm');
    assert.strictEqual(windLevel(20).key, 'moderate');
    assert.strictEqual(windLevel(38).key, 'moderate');
    assert.strictEqual(windLevel(39).key, 'strong');
    assert.strictEqual(windLevel(50).key, 'veryStrong');
    assert.strictEqual(windLevel(null).key, 'calm');
    assert.strictEqual(isStrongWind(45), true);
    assert.strictEqual(isStrongWind(30), false);
  });
  it('summarizeDay informa el viento máximo y la hora del pico', async () => {
    const { summarizeDay } = await load('forecast');
    const day = summarizeDay('2026-07-10', [
      hour(9, { windKmh: 12 }), hour(15, { windKmh: 44.6 }), hour(21, { windKmh: 20 })
    ]);
    assert.strictEqual(day.windMaxKmh, 45);
    assert.strictEqual(day.windPeakHour, 15);
  });
  it('windiestDay elige el día más ventoso y desempata por ráfagas', async () => {
    const { windiestDay } = await load('forecast');
    const days = [
      { dateKey: 'a', windMaxKmh: 30, gustMaxKmh: 50 },
      { dateKey: 'b', windMaxKmh: 45, gustMaxKmh: 60 },
      { dateKey: 'c', windMaxKmh: 45, gustMaxKmh: 80 },
      { dateKey: 'd', windMaxKmh: null, gustMaxKmh: null }
    ];
    assert.strictEqual(windiestDay(days).dateKey, 'c');
    assert.strictEqual(windiestDay([{ dateKey: 'x', windMaxKmh: null }]), null);
  });
});

describe('format', () => {
  it('relativeDay devuelve Hoy/Mañana y cruza fin de mes', async () => {
    const { relativeDay, shiftDateKey } = await load('format');
    assert.strictEqual(relativeDay('2026-12-31', '2026-12-31'), 'Hoy');
    assert.strictEqual(relativeDay('2027-01-01', '2026-12-31'), 'Mañana');
    assert.strictEqual(shiftDateKey('2026-12-31', 1), '2027-01-01');
    assert.match(relativeDay('2027-01-03', '2026-12-31'), /^[A-Za-zÁÉÍÓÚáéíóú]{3} 3$/);
  });
  it('formatea horas, grados, viento y cantidades', async () => {
    const { hourLabel, degrees, windText, amount } = await load('format');
    assert.strictEqual(hourLabel(3), '03h');
    assert.strictEqual(hourLabel(24), '00h');
    assert.strictEqual(degrees(-2.6), '-3°');
    assert.strictEqual(degrees(null), '--');
    assert.strictEqual(windText(18.4, 270), '18 km/h O');
    assert.strictEqual(windText(null, 0), '--');
    assert.strictEqual(amount(1.25, 'mm'), '1,3 mm');
  });
});

describe('forecast (integración del modelo)', () => {
  const day = (dateKey, hours, overrides = () => ({})) => hours.map(h => hour(h, {
    dateKey,
    iso: `${dateKey}T${String(h).padStart(2, '0')}:00-03:00`,
    ts: Date.parse(`${dateKey}T${String(h).padStart(2, '0')}:00:00-03:00`),
    ...overrides(h)
  }));

  it('buildForecast arma ahora, próximas horas, días y avisos del resto del día', async () => {
    const { buildForecast } = await load('forecast');
    const hourly = [
      ...day('2026-07-10', [8, 12, 16, 20], h => (h === 16 ? { precipMm: 2, tempC: 4 } : { tempC: 10 })),
      ...day('2026-07-11', [8, 12], () => ({ tempC: 6 }))
    ];
    const now = Date.parse('2026-07-10T12:30:00-03:00');
    const forecast = buildForecast(hourly, now, 7);
    assert.strictEqual(forecast.current.localHour, 12);
    assert.strictEqual(forecast.later.rainLater, true);
    assert.strictEqual(forecast.later.snowLater, false);
    assert.deepStrictEqual(forecast.daily.map(d => d.dateKey), ['2026-07-10', '2026-07-11']);
    assert.ok(forecast.upcoming.every(e => e.ts >= now - 3600000));
  });
  it('buildForecast falla de forma explícita sin datos', async () => {
    const { buildForecast } = await load('forecast');
    assert.throws(() => buildForecast([], Date.now(), 7), /no tiene datos/);
  });
  it('summarizeDay marca viento fuerte aunque el promedio sea bajo', async () => {
    const { summarizeDay } = await load('forecast');
    const result = summarizeDay('2026-07-10', [hour(10, { windKmh: 5 }), hour(14, { windKmh: 70 })]);
    assert.strictEqual(result.conditions.key, 'windy');
  });
  it('summarizeSnow ignora nevadas ya terminadas y detecta la que está en curso', async () => {
    const { summarizeSnow } = await load('snow');
    const series = [hour(2, { snowCm: 1 }), hour(3, { snowCm: 1 })];
    assert.strictEqual(summarizeSnow(series, series[1].ts + 2 * 3600000).next, null);
    assert.strictEqual(summarizeSnow(series, series[1].ts + 600000).isSnowingNow, true);
  });
});

describe('weather images', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..', 'assets', 'weather');

  it('cada condición tiene su GIF animado y su PNG estático de respaldo', async () => {
    const { WEATHER_ICON_KEYS } = await load('weather');
    for (const key of WEATHER_ICON_KEYS) {
      assert.ok(fs.existsSync(path.join(dir, 'animated', `${key}.gif`)), `falta assets/weather/animated/${key}.gif`);
      assert.ok(fs.existsSync(path.join(dir, 'static', `${key}.png`)), `falta assets/weather/static/${key}.png`);
    }
  });
  it('no hay imágenes sueltas en assets/weather que ninguna condición use', async () => {
    const { WEATHER_ICON_KEYS } = await load('weather');
    const used = new Set(WEATHER_ICON_KEYS);
    used.add('loading');
    for (const [folder, ext] of [['animated', '.gif'], ['static', '.png']]) {
      for (const file of fs.readdirSync(path.join(dir, folder)).filter(name => name.endsWith(ext))) {
        assert.ok(used.has(file.slice(0, -ext.length)), `${folder}/${file} no se usa`);
      }
    }
  });
  it('classifyConditions elige el icono de noche cuando corresponde', async () => {
    const { classifyConditions } = await load('weather');
    const base = { cloudPct: 0, precipRate: 0, snowCm: 0, windKmh: 0 };
    assert.strictEqual(classifyConditions({ ...base, isDay: true }).icon, 'clear');
    assert.strictEqual(classifyConditions({ ...base, isDay: false }).icon, 'clear-night');
    assert.strictEqual(classifyConditions({ ...base, cloudPct: 60, isDay: false }).icon, 'partly-night');
    assert.strictEqual(classifyConditions({ ...base, precipRate: 5, isDay: false }).icon, 'heavy-rain');
  });
});

describe('outfit images', () => {
  const fs = require('node:fs');
  const path = require('node:path');

  it('cada atuendo tiene su imagen en assets/outfits', async () => {
    const { OUTFIT_ASSETS } = await load('outfit-assets');
    const dir = path.join(__dirname, '..', 'assets', 'outfits');
    for (const key of Object.keys(OUTFIT_ASSETS)) {
      assert.ok(fs.existsSync(path.join(dir, `${key}.png`)), `falta assets/outfits/${key}.png`);
    }
  });
  it('todos los PNG de assets/outfits corresponden a una clave conocida (detecta typos en nombres)', async () => {
    const { OUTFIT_ASSETS } = await load('outfit-assets');
    const dir = path.join(__dirname, '..', 'assets', 'outfits');
    const files = fs.readdirSync(dir).filter(name => name.endsWith('.png'));
    assert.ok(files.length > 0);
    for (const file of files) {
      assert.ok(OUTFIT_ASSETS[file.replace(/\.png$/, '')], `${file} no coincide con ninguna clave de js/outfit-assets.js`);
    }
  });
});

describe('assets referenciados', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.join(__dirname, '..');

  it('todo assets/*.png escrito literalmente en index.html, css y js existe', () => {
    const sources = ['index.html', ...['css', 'js'].flatMap(dir =>
      fs.readdirSync(path.join(root, dir), { recursive: true })
        .filter(name => /\.(css|js)$/.test(name))
        .map(name => path.join(dir, name)))];
    const missing = [];
    for (const file of sources) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      for (const [, ref] of text.matchAll(/(assets\/[\w\-/]+\.png)(?![\w$])/g)) {
        if (!fs.existsSync(path.join(root, ref))) missing.push(`${file}: ${ref}`);
      }
    }
    assert.deepStrictEqual(missing, []);
  });
});
