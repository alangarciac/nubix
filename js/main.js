import { SPOTS } from './spots.js';
import { getCurrentCoordinates, GeolocationError } from './geolocation.js';
import { fetchForecastWithFallback } from './providers/index.js';
import { searchPlaces, isSearchableQuery } from './geocoding.js';
import { createSearchBox } from './search-box.js';
import { buildSource, describeProvider, sourceHorizonNote } from './source.js';
import { browserTimeZone } from './timezone.js';
import {
  GEO_LOCATION, spotLocation, placeLocation, defaultLocation, locationKey,
  parseStoredLocation, parseRecentPlaces, addRecentPlace
} from './location-store.js';
import { buildForecast } from './forecast.js';
import { renderAll } from './render.js';
import { renderChart, renderLegend, refreshChartVisibility, destroyChart } from './chart.js';
import { renderWindChart, renderWindLegend, destroyWindChart } from './wind-chart.js';
import { shortDay } from './format.js';

const CACHE_TTL_MS = 10 * 60 * 1000;
const STORAGE_KEYS = { location: 'nubix.location', recent: 'nubix.recent', theme: 'theme', days: 'nubix.days' };

const $ = id => document.getElementById(id);
const forecastCache = new Map();
const state = { location: null, recent: [], days: 14, hourly: null, usedProvider: null, forecast: null, latitude: null, loadId: 0 };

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
  $('site-logo').src = theme === 'light' ? 'assets/brand/logo-on-light.png' : 'assets/brand/logo-on-dark.png';
  document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f4f1e9' : '#1b1a18';
  writeStorage(STORAGE_KEYS.theme, theme);
}

function renderQuickPlaces() {
  const options = [GEO_LOCATION, ...SPOTS.map(spotLocation), ...state.recent];
  const activeKey = state.location ? locationKey(state.location) : null;
  const container = $('quick-places');
  container.replaceChildren(...options.map(location => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    if (location.kind === 'geo') {
      const icon = document.createElement('img');
      icon.className = 'chip-pin';
      icon.src = 'assets/ui/location.png';
      icon.alt = '';
      icon.width = icon.height = 128;
      chip.append(icon, 'Mi ubicación');
    } else {
      chip.textContent = location.name;
    }
    chip.setAttribute('aria-pressed', String(locationKey(location) === activeKey));
    chip.addEventListener('click', () => selectLocation(location));
    return chip;
  }));
}

async function cached(key, loader) {
  const hit = forecastCache.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.value;
  const value = await loader();
  forecastCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

function sourceCacheKey(source) {
  return source.provider === 'windguru'
    ? `windguru:${source.spot.windguruSpotId}`
    : `openmeteo:${source.lat.toFixed(2)}:${source.lon.toFixed(2)}`;
}

function renderForecast() {
  if (!state.hourly) return;
  const nowMs = Date.now();
  const forecast = buildForecast(state.hourly, nowMs, state.days);
  state.forecast = forecast;
  renderAll(forecast, state.hourly, nowMs, state.days, state.latitude);
  const note = sourceHorizonNote(forecast.daily.length, state.days, state.usedProvider);
  $('range-note').textContent = note;
  $('range-note').hidden = !note;
  drawOpenCharts();
}

function drawOpenCharts() {
  if (!state.forecast) return;
  if ($('charts').open) renderChart(state.forecast.daily, shortDay);
  if ($('wind-charts').open) renderWindChart(state.forecast.daily);
}

function describePlace(location) {
  if (location.kind === 'geo') return { title: 'Mi ubicación', detail: 'Tu ubicación' };
  const [, region = ''] = (location.label || '').split(' · ');
  // Some provinces have very long official names; the country is enough then.
  const detail = region.length > 40 ? region.split(', ').pop() : region;
  return { title: location.name, detail };
}

function showLocationInfo(location, source, result) {
  const { title, detail } = describePlace(location);
  $('place-title').textContent = title;
  const provider = describeProvider(source, result.usedProvider);
  setNote([detail, provider].filter(Boolean).join(' · '));
  const estimatesSnow = result.usedProvider !== 'openmeteo';
  $('source').textContent = `Datos: ${provider}${estimatesSnow ? ' · nieve estimada' : ''}`;
  showNotice(result.fallbackReason ? `${result.fallbackReason}: usamos ${provider}.` : '');
}

async function sourceFor(location, { fallbackOnGeoError }) {
  try {
    const coordinates = location.kind === 'geo' ? await getCurrentCoordinates() : undefined;
    return { location, source: buildSource(location, coordinates, browserTimeZone()) };
  } catch (error) {
    if (!(error instanceof GeolocationError) || !fallbackOnGeoError) throw error;
    // Location was denied or unavailable: keep the app useful with the default spot.
    const fallback = defaultLocation();
    showNotice(`${error.message} Mostramos ${fallback.name}.`);
    return { location: fallback, source: buildSource(fallback, undefined, browserTimeZone()), keepNotice: true };
  }
}

async function load(requested, { fallbackOnGeoError = false } = {}) {
  const loadId = ++state.loadId;
  setLoading(true);
  showNotice('');
  try {
    const { location, source, keepNotice } = await sourceFor(requested, { fallbackOnGeoError });
    const result = await cached(sourceCacheKey(source), () => fetchForecastWithFallback(source));
    if (loadId !== state.loadId) return;

    const geoNotice = keepNotice ? $('notice').textContent : '';
    state.location = location;
    state.hourly = result.hourly;
    state.usedProvider = result.usedProvider;
    state.latitude = source.lat;
    showLocationInfo(location, source, result);
    if (geoNotice) showNotice(`${geoNotice}${result.fallbackReason ? ` ${result.fallbackReason}.` : ''}`);
    renderQuickPlaces();
    renderForecast();
    $('content').hidden = false;
  } catch (error) {
    if (loadId !== state.loadId) return;
    showNotice(error.message || 'No se pudo cargar el pronóstico.');
  } finally {
    if (loadId === state.loadId) setLoading(false);
  }
}

/** A deliberate choice by the user: remember it and load it. */
function selectLocation(location) {
  writeStorage(STORAGE_KEYS.location, JSON.stringify(location));
  if (location.kind === 'place') {
    state.recent = addRecentPlace(state.recent, location);
    writeStorage(STORAGE_KEYS.recent, JSON.stringify(state.recent));
  }
  state.location = location;
  renderQuickPlaces();
  load(location, { fallbackOnGeoError: true });
}

function bindEvents() {
  $('locate').addEventListener('click', () => selectLocation(GEO_LOCATION));
  createSearchBox({
    input: $('place-search'),
    list: $('place-results'),
    search: searchPlaces,
    isSearchable: isSearchableQuery,
    onSelect: place => selectLocation(placeLocation(place))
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
  renderLegend(refreshChartVisibility);
  renderWindLegend();

  const savedDays = Number(readStorage(STORAGE_KEYS.days));
  if (savedDays === 7 || savedDays === 14) state.days = savedDays;
  syncDaysToggle();
  bindEvents();

  state.recent = parseRecentPlaces(readStorage(STORAGE_KEYS.recent));
  renderQuickPlaces();

  // First visit: try the device location automatically; later visits keep the last choice.
  const saved = parseStoredLocation(readStorage(STORAGE_KEYS.location));
  load(saved || GEO_LOCATION, { fallbackOnGeoError: true });
}

init();
