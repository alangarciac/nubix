const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const providerCache = new Map();

const WINDGURU_VARS = 'TMP,RH,LCLD,MCLD,HCLD,APCP1,APCP,WSPD,GUST,WDIRN';
const WINDGURU_MODEL_MIXED = 'all';
const TZ_ARGENTINA = 'America/Argentina/Buenos_Aires';
const DEFAULT_DAYS = 14;

function getCached(key) {
  const entry = providerCache.get(key);
  if (!entry || Date.now() > entry.expiresAt) return null;
  return entry.value;
}

function setCached(key, value) {
  providerCache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

/** Días proyectados en la zona horaria indicada (para agregación y texto sintético). */
function getProjectedDays(timeZone, count) {
  const result = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric'
    }).formatToParts(d);
    const weekday = (parts.find(p => p.type === 'weekday')?.value || '').slice(0, 3);
    const day = Number(parts.find(p => p.type === 'day')?.value || 0);
    const month = Number(parts.find(p => p.type === 'month')?.value || 0);
    const year = Number(parts.find(p => p.type === 'year')?.value || 0);
    result.push({ weekday, day, month, year });
  }
  return result;
}

/** Convierte viento a km/h. Windguru micro API devuelve WSPD/GUST en knots (1 knot = 1.852 km/h). */
function toKmh(value) {
  if (value == null || !Number.isFinite(value)) return null;
  return value * 1.852;
}

/** Convierte dirección cardinal (N, ESE, etc.) a grados 0–360. Acepta también número en grados. */
const CARDINAL_TO_DEG = {
  N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5,
  S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5
};
function parseWindDirection(value) {
  if (value == null) return null;
  if (Number.isFinite(Number(value))) return (Number(value) % 360 + 360) % 360;
  const key = String(value).trim().toUpperCase();
  return CARDINAL_TO_DEG[key] ?? null;
}

/**
 * Parsea la respuesta en texto de Windguru (uno o varios bloques cuando m=all).
 * Devuelve mapa (day, hour) -> { tmp, rh, lcld, mcld, hcld, wsp, gust, wdir, apcp1, apcp }.
 */
function parseWindguruRaw(text) {
  const lines = String(text || '').split('\n');
  const dataRegex = /^\s*[A-Za-z]{3}\s+(\d{1,2})\.\s+(\d{2})h\s+(.+)$/;
  const hourlyByKey = new Map();

  let variableNames = [];
  let varIndex = {};

  for (const line of lines) {
    if (line.includes('Date') && line.includes('TMP')) {
      variableNames = line.trim().split(/\s+/).filter(t => t !== 'Date');
      varIndex = {};
      variableNames.forEach((name, i) => { varIndex[name] = i; });
      continue;
    }

    const match = line.match(dataRegex);
    if (!match) continue;

    const day = Number(match[1]);
    const hour = match[2].replace('h', '');
    const rawTokens = match[3].trim().split(/\s+/);
    const values = rawTokens.map(v => {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    });

    const pick = (names) => {
      for (const n of names) {
        if (varIndex[n] !== undefined) return values[varIndex[n]];
      }
      return null;
    };
    const pickRaw = (names) => {
      for (const n of names) {
        if (varIndex[n] !== undefined) return rawTokens[varIndex[n]];
      }
      return null;
    };

    const tmp = pick(['TMP']);
    const rh = pick(['RH']);
    const lcld = pick(['LCLD']);
    const mcld = pick(['MCLD']);
    const hcld = pick(['HCLD']);
    const wsp = pick(['WSPD', 'WSP', 'WINDSPD', 'WIND']);
    const gust = pick(['GUST']);
    const wdirRaw = pickRaw(['WDIRN', 'WDIR', 'WDEG', 'WINDDIR']);
    const wdir = parseWindDirection(wdirRaw ?? pick(['WDIRN', 'WDIR', 'WDEG', 'WINDDIR']));
    const apcp1 = pick(['APCP1']);
    const apcp = pick(['APCP']);

    const key = `${day}-${hour}`;
    const wspKmh = toKmh(wsp);
    const gustKmh = toKmh(gust);

    if (!hourlyByKey.has(key)) {
      hourlyByKey.set(key, {
        tmp: [],
        rh: [],
        lcld: [],
        mcld: [],
        hcld: [],
        wsp: [],
        gust: [],
        wdir: [],
        apcp1: [],
        apcp: []
      });
    }
    const row = hourlyByKey.get(key);
    if (tmp != null) row.tmp.push(tmp);
    if (rh != null) row.rh.push(rh);
    if (lcld != null) row.lcld.push(lcld);
    if (mcld != null) row.mcld.push(mcld);
    if (hcld != null) row.hcld.push(hcld);
    if (wspKmh != null) row.wsp.push(wspKmh);
    if (gustKmh != null) row.gust.push(gustKmh);
    if (wdir != null) row.wdir.push(wdir);
    if (apcp1 != null) row.apcp1.push(apcp1);
    if (apcp != null) row.apcp.push(apcp);
  }

  return hourlyByKey;
}

/**
 * Nubosidad total combinada a partir de capas (LCLD, MCLD, HCLD en 0-100).
 * Con capas superpuestas: total = 100 * (1 - (1-L/100)*(1-M/100)*(1-H/100)).
 * Valores null se tratan como 0.
 */
function combinedCloudPct(lcld, mcld, hcld) {
  const L = (lcld != null && Number.isFinite(lcld)) ? Math.max(0, Math.min(100, lcld)) / 100 : 0;
  const M = (mcld != null && Number.isFinite(mcld)) ? Math.max(0, Math.min(100, mcld)) / 100 : 0;
  const H = (hcld != null && Number.isFinite(hcld)) ? Math.max(0, Math.min(100, hcld)) / 100 : 0;
  const clear = (1 - L) * (1 - M) * (1 - H);
  return 100 * (1 - clear);
}

/**
 * Agrega datos horarios por día: max/min temperatura, nubosidad diaria representativa (promedio de
 * nubosidad combinada por hora), viento: solo velocidad sostenida (máx. del día). Precip total (suma mm/h).
 * hourlyByKey: Map de parseWindguruRaw. projectedDays: array de { day }.
 */
function aggregateByDay(hourlyByKey, projectedDays) {
  return projectedDays.map(({ day }) => {
    const dayNum = Number(day);
    let maxTemp = -Infinity;
    let minTemp = Infinity;
    let minWind = Infinity;
    let maxSustained = -Infinity;
    let maxGust = -Infinity;
    let rhSum = 0;
    let rhCount = 0;
    let precipSum = 0;
    let windDirX = 0;
    let windDirY = 0;
    const cloudHourly = [];

    for (const [key, row] of hourlyByKey) {
      const [d] = key.split('-').map(Number);
      if (d !== dayNum) continue;

      if (row.tmp.length) {
        const vals = row.tmp;
        maxTemp = Math.max(maxTemp, ...vals);
        minTemp = Math.min(minTemp, ...vals);
      }
      if (row.rh.length) {
        rhSum += row.rh.reduce((a, b) => a + b, 0) / row.rh.length;
        rhCount += 1;
      }
      const l = row.lcld.length ? row.lcld.reduce((a, b) => a + b, 0) / row.lcld.length : null;
      const m = row.mcld.length ? row.mcld.reduce((a, b) => a + b, 0) / row.mcld.length : null;
      const h = row.hcld.length ? row.hcld.reduce((a, b) => a + b, 0) / row.hcld.length : null;
      if (l != null || m != null || h != null) {
        const pct = combinedCloudPct(l, m, h);
        cloudHourly.push(pct);
      }
      if (row.wsp.length) {
        const hourlySustained = row.wsp.reduce((a, b) => a + b, 0) / row.wsp.length;
        minWind = Math.min(minWind, hourlySustained);
        maxSustained = Math.max(maxSustained, hourlySustained);
      }
      if (row.gust.length) {
        const hourlyGust = row.gust.reduce((a, b) => a + b, 0) / row.gust.length;
        maxGust = Math.max(maxGust, hourlyGust);
      }
      if (row.apcp1.length) precipSum += row.apcp1.reduce((a, b) => a + b, 0) / row.apcp1.length;
      else if (row.apcp.length) precipSum += row.apcp.reduce((a, b) => a + b, 0) / row.apcp.length;
      if (row.wdir.length && row.wsp.length) {
        const wdirDeg = row.wdir.reduce((a, b) => a + b, 0) / row.wdir.length;
        const wspAvg = row.wsp.reduce((a, b) => a + b, 0) / row.wsp.length;
        const rad = (wdirDeg * Math.PI) / 180;
        windDirX += wspAvg * Math.cos(rad);
        windDirY += wspAvg * Math.sin(rad);
      }
    }

    const cloudPct = cloudHourly.length
      ? Math.round((cloudHourly.reduce((a, b) => a + b, 0) / cloudHourly.length) * 10) / 10
      : null;

    const gustMax = maxGust === -Infinity ? null : maxGust;
    const sustainedMax = maxSustained === -Infinity ? null : maxSustained;
    const windSustainedKmh = sustainedMax != null ? Math.round(sustainedMax * 10) / 10 : null;
    const windGustKmh = gustMax != null ? Math.round(gustMax * 10) / 10 : null;

    let windDirDeg = null;
    if (windDirX !== 0 || windDirY !== 0) {
      windDirDeg = (Math.atan2(windDirY, windDirX) * 180 / Math.PI + 360) % 360;
      windDirDeg = Math.round(windDirDeg);
    }

    return {
      day: dayNum,
      max_temperature: maxTemp === -Infinity ? null : Math.round(maxTemp * 10) / 10,
      min_temperature: minTemp === Infinity ? null : Math.round(minTemp * 10) / 10,
      cloud_pct: cloudPct,
      wind_sustained_kmh: windSustainedKmh,
      wind_gust_kmh: windGustKmh,
      wind_dir_deg: windDirDeg,
      rh: rhCount ? Math.round((rhSum / rhCount) * 10) / 10 : 50,
      precip: Math.max(0, Math.round(precipSum * 10) / 10)
    };
  });
}

/**
 * Genera texto en formato Windguru que el frontend puede parsear (parseWindguruForecast).
 * Por día: dos líneas (00h min temp, 12h max temp), nubosidad 0-100, precipitación en la primera
 * línea. Solo se usa velocidad sostenida (máx. del día): WSP = esa velocidad, GUST = 0.
 */
function toSyntheticWindguruText(projectedDays, dailyAggregates) {
  const header = 'Date TMP RH LCLD MCLD HCLD APCP1 APCP SNOW WSP GUST WDIR';
  const lines = [header];

  projectedDays.forEach((proj, i) => {
    const agg = dailyAggregates[i];
    if (!agg || (agg.max_temperature == null && agg.min_temperature == null)) return;

    const cloud = agg.cloud_pct != null ? Math.round(Math.max(0, Math.min(100, agg.cloud_pct))) : 0;
    const wsp = agg.wind_sustained_kmh != null ? agg.wind_sustained_kmh : 0;
    const gust = 0;
    const wdir = agg.wind_dir_deg != null ? Math.round(agg.wind_dir_deg) : 0;
    const rh = agg.rh != null ? agg.rh : 50;
    const minT = agg.min_temperature != null ? agg.min_temperature : agg.max_temperature;
    const maxT = agg.max_temperature != null ? agg.max_temperature : agg.min_temperature;
    const precip = agg.precip != null && agg.precip > 0 ? agg.precip : 0;

    lines.push(`${proj.weekday}  ${proj.day}. 00h  ${minT} ${rh} ${cloud} ${cloud} ${cloud} ${precip} 0 0 ${wsp} ${gust} ${wdir}`);
    lines.push(`${proj.weekday}  ${proj.day}. 12h  ${maxT} ${rh} ${cloud} ${cloud} ${cloud} 0 0 0 ${wsp} ${gust} ${wdir}`);
  });

  return lines.join('\n');
}

/**
 * Obtiene datos de Windguru, agrega por día (temp max/min, nubosidad combinada LCLD/MCLD/HCLD,
 * precipitación total, wind_avg en km/h) y devuelve texto sintético compatible con el dashboard.
 */
async function fetchAndProcessWindguru(spotId, tz) {
  const upstreamParams = new URLSearchParams({
    s: spotId,
    m: WINDGURU_MODEL_MIXED,
    v: WINDGURU_VARS,
    tz: tz
  });

  const upstreamRes = await fetch(`https://micro.windguru.cz/?${upstreamParams.toString()}`, {
    headers: { 'User-Agent': 'clima-windguru-proxy/1.0' }
  });

  if (!upstreamRes.ok) {
    const body = await upstreamRes.text();
    throw new Error(body || 'Windguru upstream error');
  }

  let text = await upstreamRes.text();
  const preMatch = text.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  if (preMatch) text = preMatch[1];
  const timeZone = tz === '-3' ? TZ_ARGENTINA : 'UTC';
  const projectedDays = getProjectedDays(timeZone, DEFAULT_DAYS);
  const hourlyByKey = parseWindguruRaw(text);

  if (hourlyByKey.size === 0) {
    throw new Error('No se pudo interpretar la respuesta de Windguru');
  }

  const dailyAggregates = aggregateByDay(hourlyByKey, projectedDays);
  return toSyntheticWindguruText(projectedDays, dailyAggregates);
}

app.use(express.static(__dirname));

app.get('/api/windguru', async (req, res) => {
  const spotId = String(req.query.spotId || '').trim();
  const model = String(req.query.model || 'gfs').trim();
  const vars = String(req.query.vars || 'TMP,RH,LCLD,MCLD,HCLD,APCP1,APCP').trim();
  const tz = String(req.query.tz || '-3').trim();

  if (!spotId) {
    res.status(400).send('Missing required query parameter: spotId');
    return;
  }

  const cacheKey = `windguru:${spotId}:mixed:${tz}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.send(cached);
  }

  try {
    const text = await fetchAndProcessWindguru(spotId, tz);
    setCached(cacheKey, text);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(text);
  } catch (error) {
    res.status(502).send(error.message || 'Failed to fetch Windguru data');
  }
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const server = app.listen(PORT, () => {
  console.log(`Servidor iniciado en http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nEl puerto ${PORT} ya está en uso.`);
    console.error('Cierra el otro proceso o usa: kill $(lsof -t -i:' + PORT + ')\n');
  } else {
    console.error('Error del servidor:', err.message);
  }
  process.exit(1);
});
