import { SPOTS, DEFAULT_SPOT_ID, resolveSourceForCoordinates } from './spots.js';
import { getCurrentCoordinates, GeolocationError } from './geolocation.js';
import { fetchWindguru } from './providers/windguru.js';
import { fetchOpenMeteo } from './providers/openmeteo.js';
import { buildForecast } from './forecast.js';
import { renderAll } from './render.js';
import { renderChart, renderLegend, refreshChartVisibility, destroyChart } from './chart.js';
import { renderWindChart, renderWindLegend, destroyWindChart } from './wind-chart.js';
import { shortDay } from './format.js';

const CACHE_TTL_MS = 10 * 60 * 1000;
const GEO_CHOICE = 'geo';
const STORAGE_KEYS = { location: 'nubix.location', theme: 'theme', days: 'nubix.days' };

const $ = id => document.getElementById(id);
const hourlyCache = new Map();
const state = { choice: null, days: 14, hourly: null, forecast: null, latitude: null, loadId: 0 };

function readStorage(key) {
  try { return localStorage.getItem(key); } catch (error) { return null; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch (error) { /* private mode: preference is not persisted */ }
}

function setLoading(isLoading) {
  const el = $('loading');
  el.classList.toggle('visible', isLoading);
  el.setAttribute('aria-busy', String(isLoading));
}

function showNotice(message) {
  const el = $('notice');
  el.textContent = message || '';
  el.hidden = !message;
}

function setNote(message) {
  const el = $('location-note');
  el.textContent = message || '';
  el.hidden = !message;
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('site-logo').src = theme === 'light' ? 'assets/4.png' : 'assets/1.png';
  document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f4f1e9' : '#1b1a18';
  writeStorage(STORAGE_KEYS.theme, theme);
}

function fillLocationSelect() {
  const options = [`<option value="${GEO_CHOICE}">📍 Mi ubicación</option>`]
    .concat(SPOTS.map(spot => `<option value="spot:${spot.id}">${spot.name}</option>`));
  $('location').innerHTML = options.join('');
}

async function cached(key, loader) {
  const hit = hourlyCache.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.value;
  const value = await loader();
  hourlyCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

/** Turns the current choice into { provider, spot|coords, note } ready to fetch. */
async function resolveSource(choice) {
  if (choice === GEO_CHOICE) {
    const { lat, lon } = await getCurrentCoordinates();
    const source = resolveSourceForCoordinates(lat, lon);
    if (source.provider === 'windguru') {
      return { ...source, note: `📍 Cerca de ${source.spot.name} (a ${Math.round(source.distanceKm)} km) · Windguru` };
    }
    return { ...source, note: `📍 ${lat.toFixed(2)}, ${lon.toFixed(2)} · Open-Meteo (sin spot de Windguru cerca)` };
  }
  const spot = SPOTS.find(s => `spot:${s.id}` === choice) || SPOTS.find(s => s.id === DEFAULT_SPOT_ID);
  return { provider: 'windguru', spot, distanceKm: 0, note: '' };
}

async function fetchHourly(source) {
  if (source.provider === 'windguru') {
    return cached(`windguru:${source.spot.windguruSpotId}`, () => fetchWindguru(source.spot.windguruSpotId));
  }
  const key = `openmeteo:${source.lat.toFixed(2)}:${source.lon.toFixed(2)}`;
  return cached(key, () => fetchOpenMeteo(source.lat, source.lon));
}

function renderForecast() {
  if (!state.hourly) return;
  const nowMs = Date.now();
  const forecast = buildForecast(state.hourly, nowMs, state.days);
  state.forecast = forecast;
  renderAll(forecast, state.hourly, nowMs, state.days, state.latitude);
  drawOpenCharts();
}

function drawOpenCharts() {
  if (!state.forecast) return;
  if ($('charts').open) renderChart(state.forecast.daily, shortDay);
  if ($('wind-charts').open) renderWindChart(state.forecast.daily);
}

function describeSource(source) {
  const base = source.provider === 'windguru' ? 'Windguru' : 'Open-Meteo';
  $('source').textContent = `Datos: ${base}${source.provider === 'windguru' ? ' · nieve estimada' : ''}`;
}

async function load(choice, { fallbackOnGeoError = false } = {}) {
  const loadId = ++state.loadId;
  setLoading(true);
  showNotice('');
  try {
    let source;
    try {
      source = await resolveSource(choice);
    } catch (error) {
      if (!(error instanceof GeolocationError) || !fallbackOnGeoError) throw error;
      // Location was denied or unavailable: keep the app useful with the default spot.
      showNotice(`${error.message} Mostramos ${SPOTS.find(s => s.id === DEFAULT_SPOT_ID).name}.`);
      choice = `spot:${DEFAULT_SPOT_ID}`;
      source = await resolveSource(choice);
    }
    const hourly = await fetchHourly(source);
    if (loadId !== state.loadId) return;

    state.choice = choice;
    state.hourly = hourly;
    state.latitude = source.provider === 'windguru' ? source.spot.lat : source.lat;
    $('location').value = choice;
    setNote(source.note);
    describeSource(source);
    renderForecast();
    $('content').hidden = false;
  } catch (error) {
    if (loadId !== state.loadId) return;
    showNotice(error.message || 'No se pudo cargar el pronóstico.');
  } finally {
    if (loadId === state.loadId) setLoading(false);
  }
}

function bindEvents() {
  $('location').addEventListener('change', event => {
    writeStorage(STORAGE_KEYS.location, event.target.value);
    load(event.target.value, { fallbackOnGeoError: true });
  });
  $('locate').addEventListener('click', () => {
    writeStorage(STORAGE_KEYS.location, GEO_CHOICE);
    load(GEO_CHOICE);
  });
  $('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    drawOpenCharts();
  });
  document.querySelectorAll('.segmented button').forEach(button => {
    button.addEventListener('click', () => {
      state.days = Number(button.dataset.days);
      writeStorage(STORAGE_KEYS.days, String(state.days));
      syncDaysToggle();
      renderForecast();
    });
  });
  $('charts').addEventListener('toggle', () => {
    if ($('charts').open && state.forecast) renderChart(state.forecast.daily, shortDay);
    else destroyChart();
  });
  $('wind-charts').addEventListener('toggle', () => {
    if ($('wind-charts').open && state.forecast) renderWindChart(state.forecast.daily);
    else destroyWindChart();
  });
  // Refresh "now" when the tab comes back after a while.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.hourly) renderForecast();
  });
}

function syncDaysToggle() {
  document.querySelectorAll('.segmented button').forEach(button => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.days) === state.days));
  });
}

function init() {
  $('footer-year').textContent = new Date().getFullYear();
  setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  fillLocationSelect();
  renderLegend(refreshChartVisibility);
  renderWindLegend();

  const savedDays = Number(readStorage(STORAGE_KEYS.days));
  if (savedDays === 7 || savedDays === 14) state.days = savedDays;
  syncDaysToggle();
  bindEvents();

  // First visit: try the device location automatically; later visits keep the last choice.
  const saved = readStorage(STORAGE_KEYS.location);
  const choice = saved && (saved === GEO_CHOICE || SPOTS.some(s => `spot:${s.id}` === saved)) ? saved : GEO_CHOICE;
  load(choice, { fallbackOnGeoError: true });
}

init();
