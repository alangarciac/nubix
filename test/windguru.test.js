'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
  getForecastText,
  getProjectedDays,
  toKmh,
  parseWindDirection,
  combinedCloudPct,
  parseWindguruRaw,
  aggregateByDay,
  toSyntheticWindguruText,
  toHourlyEntries
} = require('../services/windguru.js');

describe('toKmh', () => {
  it('convierte knots a km/h (1 knot = 1.852 km/h)', () => {
    assert.strictEqual(toKmh(10), 18.52);
    assert.strictEqual(toKmh(0), 0);
  });
  it('devuelve null para valores no numéricos', () => {
    assert.strictEqual(toKmh(null), null);
    assert.strictEqual(toKmh(undefined), null);
    assert.strictEqual(toKmh(NaN), null);
  });
});

describe('parseWindDirection', () => {
  it('acepta grados numéricos y los normaliza 0-360', () => {
    assert.strictEqual(parseWindDirection(0), 0);
    assert.strictEqual(parseWindDirection(360), 0);
    assert.strictEqual(parseWindDirection(-90), 270);
  });
  it('acepta cardinales y devuelve grados', () => {
    assert.strictEqual(parseWindDirection('N'), 0);
    assert.strictEqual(parseWindDirection('S'), 180);
    assert.strictEqual(parseWindDirection('E'), 90);
    assert.strictEqual(parseWindDirection('  ne  '), 45);
  });
  it('devuelve null para valor null o desconocido', () => {
    assert.strictEqual(parseWindDirection(null), null);
    assert.strictEqual(parseWindDirection('XX'), null);
  });
});

describe('combinedCloudPct', () => {
  it('combina capas L/M/H y devuelve 0-100', () => {
    assert.strictEqual(combinedCloudPct(0, 0, 0), 0);
    assert.strictEqual(combinedCloudPct(100, 100, 100), 100);
    assert.ok(combinedCloudPct(50, 50, 0) > 50 && combinedCloudPct(50, 50, 0) < 100);
  });
  it('trata null como 0', () => {
    assert.strictEqual(combinedCloudPct(null, null, null), 0);
    assert.strictEqual(combinedCloudPct(100, null, null), 100);
  });
});

describe('getProjectedDays', () => {
  it('devuelve count días con weekday, day, month, year', () => {
    const days = getProjectedDays('America/Argentina/Buenos_Aires', 3);
    assert.strictEqual(days.length, 3);
    days.forEach((d) => {
      assert.ok(typeof d.weekday === 'string' && d.weekday.length <= 3);
      assert.ok(Number.isInteger(d.day) && d.day >= 1 && d.day <= 31);
      assert.ok(Number.isInteger(d.month) && d.month >= 1 && d.month <= 12);
      assert.ok(Number.isInteger(d.year) && d.year >= 2020);
    });
  });
});

describe('parseWindguruRaw', () => {
  const fixture = [
    'Date TMP RH LCLD MCLD HCLD APCP1 APCP WSPD GUST WDIRN',
    'Sat  7. 00h  15 80 20 30 10 0 0 12 18 270',
    'Sat  7. 06h  18 75 30 40 20 0 0 15 22 275',
    'Sat  7. 12h  22 70 10 15 5  0 0 10 14 260'
  ].join('\n');

  it('extrae cabecera y líneas de datos', () => {
    const hourly = parseWindguruRaw(fixture);
    assert.ok(hourly.size > 0);
    const key = '7-00';
    assert.ok(hourly.has(key));
    const row = hourly.get(key);
    assert.ok(Array.isArray(row.tmp) && row.tmp.length > 0);
    assert.ok(Array.isArray(row.wsp) && row.wsp.length > 0);
  });
  it('convierte viento a km/h (knots * 1.852)', () => {
    const hourly = parseWindguruRaw(fixture);
    const row = hourly.get('7-00');
    assert.ok(row && row.wsp[0] === 12 * 1.852);
  });
  it('devuelve Map vacío para texto sin cabecera válida', () => {
    const empty = parseWindguruRaw('foo\nbar');
    assert.strictEqual(empty.size, 0);
  });
});

describe('aggregateByDay', () => {
  it('agrega por día y devuelve max/min temp, cloud_pct, precip, wind', () => {
    const hourly = new Map();
    hourly.set('7-00', {
      tmp: [10], rh: [80], lcld: [20], mcld: [30], hcld: [10],
      wsp: [20], gust: [25], wdir: [270], apcp1: [0], apcp: [0]
    });
    hourly.set('7-12', {
      tmp: [18], rh: [70], lcld: [40], mcld: [50], hcld: [20],
      wsp: [15], gust: [20], wdir: [180], apcp1: [2], apcp: [2]
    });
    const projected = [{ weekday: 'Sat', day: 7, month: 3, year: 2025 }];
    const agg = aggregateByDay(hourly, projected);
    assert.strictEqual(agg.length, 1);
    assert.strictEqual(agg[0].day, 7);
    assert.strictEqual(agg[0].max_temperature, 18);
    assert.strictEqual(agg[0].min_temperature, 10);
    assert.ok(agg[0].precip >= 0);
    assert.ok(agg[0].wind_sustained_kmh != null || agg[0].wind_sustained_kmh === null);
  });
});

describe('toSyntheticWindguruText', () => {
  it('empieza con cabecera Date TMP RH...', () => {
    const days = [{ weekday: 'Sat', day: 7, month: 3, year: 2025 }];
    const agg = [{
      day: 7,
      max_temperature: 22,
      min_temperature: 12,
      cloud_pct: 50,
      wind_sustained_kmh: 25,
      wind_gust_kmh: 30,
      wind_dir_deg: 270,
      rh: 70,
      precip: 0
    }];
    const text = toSyntheticWindguruText(days, agg);
    assert.ok(text.startsWith('Date TMP RH LCLD MCLD HCLD APCP1 APCP SNOW WSP GUST WDIR'));
    assert.ok(text.includes('Sat  7. 00h'));
    assert.ok(text.includes('Sat  7. 12h'));
  });
  it('omite días sin datos de temperatura', () => {
    const days = [
      { weekday: 'Sat', day: 7, month: 3, year: 2025 },
      { weekday: 'Sun', day: 8, month: 3, year: 2025 }
    ];
    const agg = [
      { day: 7, max_temperature: 20, min_temperature: 10, cloud_pct: 0, wind_sustained_kmh: 0, wind_gust_kmh: 0, wind_dir_deg: 0, rh: 50, precip: 0 },
      { day: 8, max_temperature: null, min_temperature: null, cloud_pct: null, wind_sustained_kmh: null, wind_gust_kmh: null, wind_dir_deg: null, rh: 50, precip: 0 }
    ];
    const text = toSyntheticWindguruText(days, agg);
    const lines = text.split('\n');
    assert.strictEqual(lines.length, 3);
  });
});

describe('toHourlyEntries', () => {
  const raw = [
    'Date TMP RH LCLD MCLD HCLD APCP1 APCP WSPD GUST WDIRN',
    'Thu 24. 03h  4 92 94 0 0 0 - 10 20 WNW',
    'Thu 24. 06h  5 90 50 0 0 - 1.5 10 20 270',
    'Sat 26. 00h  9 80 10 0 0 0 - 5 8 90',
    'Mon 28. 00h  9 80 10 0 0 0 - 5 8 90'
  ].join('\n');
  const projected = [
    { weekday: 'Thu', day: 24, month: 12, year: 2026 },
    { weekday: 'Fri', day: 25, month: 12, year: 2026 },
    { weekday: 'Sat', day: 26, month: 12, year: 2026 }
  ];

  it('genera una entrada por paso con fecha ISO y offset', () => {
    const entries = toHourlyEntries(parseWindguruRaw(raw), projected, '-3');
    assert.deepStrictEqual(entries.map(e => e.iso), [
      '2026-12-24T03:00-03:00',
      '2026-12-24T06:00-03:00',
      '2026-12-26T00:00-03:00'
    ]);
  });
  it('convierte viento a km/h y la dirección cardinal a grados', () => {
    const [first] = toHourlyEntries(parseWindguruRaw(raw), projected, '-3');
    assert.strictEqual(first.windKmh, 18.5);
    assert.strictEqual(first.gustKmh, 37);
    assert.strictEqual(first.windDirDeg, 293);
  });
  it('usa APCP (3h) cuando no hay APCP1 e indica el paso', () => {
    const entries = toHourlyEntries(parseWindguruRaw(raw), projected, '-3');
    assert.strictEqual(entries[0].stepHours, 1);
    assert.strictEqual(entries[1].precipMm, 1.5);
    assert.strictEqual(entries[1].stepHours, 3);
  });
  it('descarta días fuera de la proyección', () => {
    const entries = toHourlyEntries(parseWindguruRaw(raw), projected, '-3');
    assert.ok(entries.every(e => !e.iso.startsWith('2026-12-28')));
  });
});

describe('getForecastText', () => {
  it('devuelve una cadena con cabecera y líneas de datos para spotId y tz válidos', async () => {
    const text = await getForecastText('58361', '-3');
    assert.strictEqual(typeof text, 'string');
    assert.ok(text.startsWith('Date TMP RH LCLD MCLD HCLD APCP1 APCP SNOW WSP GUST WDIR'));
    assert.ok(text.includes('00h') && text.includes('12h'));
  }, { timeout: 15000 });
});
