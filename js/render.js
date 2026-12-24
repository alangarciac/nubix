import { conditionsFor } from './forecast.js';
import { suggestOutfit } from './outfit.js';
import { outfitAsset } from './outfit-assets.js';
import { summarizeSnow, isWinterAt, precipRateMmPerHour } from './snow.js';
import { windLevel } from './weather.js';
import { windiestDay } from './forecast.js';
import { relativeDay, shortDay, hourLabel, degrees, windText, amount } from './format.js';

const $ = id => document.getElementById(id);

/** Small UI icon from assets/ui/ with an emoji fallback (both are constants, safe in markup). */
function uiIcon(name, emoji, sizeClass = 'chip-icon') {
  return `<span class="${sizeClass}"><img class="wx-icon" src="assets/ui/${name}.png" alt="" width="128" height="128" decoding="async" data-emoji="${emoji}"
    onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:this.dataset.emoji}))"></span>`;
}

const ICON_ERROR_TO_EMOJI = "this.replaceWith(Object.assign(document.createElement('span'),{textContent:this.dataset.emoji}))";

/**
 * Static weather icon from assets/weather/static/ with the emoji as a fallback when the file
 * is missing. The emoji and icon name are constants from weather.js, so they are safe in markup.
 */
function weatherIcon(conditions) {
  return `<img class="wx-icon" src="assets/weather/static/${conditions.icon}.png" alt="" width="320" height="320" decoding="async" data-emoji="${conditions.emoji}"
    onerror="${ICON_ERROR_TO_EMOJI}">`;
}

/**
 * Animated icon, only for the "Ahora" card. Fallback chain: GIF, static PNG, emoji; users who
 * prefer reduced motion get the PNG directly.
 */
function animatedWeatherIcon(conditions) {
  const base = 'assets/weather/';
  const fallback = "if(!this.dataset.staticTried){this.dataset.staticTried='1';this.src=this.dataset.static}else{"
    + ICON_ERROR_TO_EMOJI + '}';
  return `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${base}static/${conditions.icon}.png">`
    + `<img class="wx-icon" src="${base}animated/${conditions.icon}.gif" alt="" width="256" height="256" decoding="async"`
    + ` data-static="${base}static/${conditions.icon}.png" data-emoji="${conditions.emoji}" onerror="${fallback}"></picture>`;
}

function stat(label, value) {
  return `<div class="stat"><span class="stat-label">${label}</span><span class="stat-value">${value}</span></div>`;
}

export function renderHero({ current, currentConditions }) {
  const feelsDiffers = Number.isFinite(current.feelsC) && Math.abs(current.feelsC - current.tempC) >= 1;
  const rate = precipRateMmPerHour(current);
  $('hero').innerHTML = `
    <div>
      <div class="hero-temp" aria-label="${Math.round(current.tempC)} grados">${Math.round(current.tempC)}<sup>°C</sup></div>
      <div class="hero-condition">${currentConditions.label}</div>
      ${feelsDiffers ? `<div class="hero-feels">Sensación térmica ${degrees(current.feelsC)}</div>` : ''}
    </div>
    <div class="hero-emoji" role="img" aria-label="${currentConditions.label}">${animatedWeatherIcon(currentConditions)}</div>
    <div class="stats">
      ${stat('Viento', windText(current.windKmh, current.windDirDeg))}
      ${stat('Ráfagas', Number.isFinite(current.gustKmh) ? `${Math.round(current.gustKmh)} km/h` : '--')}
      ${stat('Humedad', Number.isFinite(current.rh) ? `${Math.round(current.rh)}%` : '--')}
      ${stat(current.snowCm > 0 ? 'Nieve' : 'Lluvia', rate > 0 ? amount(current.snowCm > 0 ? current.snowCm : current.precipMm, current.snowCm > 0 ? 'cm' : 'mm') : 'Sin precip.')}
    </div>`;
}

function outfitIcon(key) {
  const asset = outfitAsset(key);
  // The image is optional: if the file is missing it is swapped for the emoji.
  // `asset.emoji` is a constant from outfit-assets.js, so it is safe in markup.
  return `<div class="outfit-item">
    <div class="outfit-icon" role="img" aria-label="${asset.label}">
      <img src="${asset.img}" alt="" width="256" height="256" decoding="async" data-emoji="${asset.emoji}"
           onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:this.dataset.emoji}))">
    </div>
    <span class="outfit-label">${asset.label}</span>
  </div>`;
}

export function renderOutfit({ current, later }) {
  const result = suggestOutfit({
    tempC: current.tempC,
    windKmh: current.windKmh,
    precipMm: precipRateMmPerHour(current),
    snowCm: current.snowCm || 0,
    cloudPct: current.cloudPct,
    isDay: current.isDay
  }, later);
  $('outfit').innerHTML = `
    <div class="outfit-items">${result.items.map(outfitIcon).join('')}</div>
    <p class="outfit-headline">${result.headline}</p>
    ${result.tips.length ? `<ul class="tips">${result.tips.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}`;
}

function windowLabel(window, todayKey) {
  const day = relativeDay(window.startIso.slice(0, 10), todayKey);
  const startHour = Number(window.startIso.slice(11, 13));
  const endHour = Number(window.endIso.slice(11, 13)) + window.endStepHours;
  return `${day} · ${hourLabel(startHour)} a ${hourLabel(endHour)}`;
}

export function renderSnow({ current }, hourly, nowMs, totalDays, latitude) {
  const card = $('snow-card');
  // Snow information only makes sense in the location's winter months.
  card.hidden = !isWinterAt(current.dateKey, latitude);
  if (card.hidden) return;

  const summary = summarizeSnow(hourly, nowMs);
  const todayKey = current.dateKey;

  if (!summary.next) {
    $('snow').innerHTML = `<p class="snow-headline">Sin nevadas previstas</p>
      <p class="hero-feels">No se espera nieve en los próximos ${totalDays} días.</p>`;
    return;
  }

  const headline = summary.isSnowingNow
    ? 'Está nevando ahora'
    : `Nieva ${relativeDay(summary.next.startIso.slice(0, 10), todayKey).toLowerCase()}`;
  const windows = summary.windows.slice(0, 4);
  $('snow').innerHTML = `
    <p class="snow-headline">${uiIcon('snowflake', '❄️', 'heading-icon')}${headline}</p>
    <p class="hero-feels">Acumulado previsto: ${summary.estimated ? '~' : ''}${amount(summary.totalCm, 'cm')}</p>
    <ul class="snow-list">
      ${windows.map(w => `<li><span>${windowLabel(w, todayKey)}</span><strong>${w.estimated ? '~' : ''}${amount(w.totalCm, 'cm')}</strong></li>`).join('')}
    </ul>
    ${summary.estimated ? '<p class="estimate-tag">Estimado a partir de lluvia con temperaturas cercanas a 0 °C.</p>' : ''}`;
}

export function renderHourly({ upcoming, current }) {
  $('hourly').innerHTML = upcoming.map(entry => {
    const conditions = conditionsFor(entry);
    const snowing = entry.snowCm > 0;
    const precipText = snowing
      ? `${amount(entry.snowCm, 'cm')}`
      : entry.precipMm > 0 ? `${amount(entry.precipMm, 'mm')}` : '';
    const isNow = entry.ts === current.ts;
    return `<div class="hour${isNow ? ' is-now' : ''}">
      <span class="hour-time">${isNow ? 'Ahora' : hourLabel(entry.localHour)}</span>
      <span class="hour-emoji" role="img" aria-label="${conditions.label}">${weatherIcon(conditions)}</span>
      <span class="hour-temp">${degrees(entry.tempC)}</span>
      <span class="hour-precip${snowing ? ' is-snow' : ''}">${precipText}</span>
    </div>`;
  }).join('');
}

export function renderDaily({ daily, current }) {
  const lows = daily.map(d => d.minC).filter(Number.isFinite);
  const highs = daily.map(d => d.maxC).filter(Number.isFinite);
  const lowest = Math.min(...lows);
  const span = Math.max(1, Math.max(...highs) - lowest);

  $('daily').innerHTML = daily.map(day => {
    const left = ((day.minC - lowest) / span) * 100;
    const width = Math.max(6, ((day.maxC - day.minC) / span) * 100);
    const chips = [];
    if (day.snowCm >= 0.2) chips.push(`<span class="chip-snow">${uiIcon('snowflake', '❄️')}${day.snowEstimated ? '~' : ''}${amount(day.snowCm, 'cm')}</span>`);
    if (day.precipMm >= 0.2 && !(day.snowCm >= 0.2)) chips.push(`<span class="chip-rain">${uiIcon('drop', '💧')}${amount(day.precipMm, 'mm')}</span>`);
    chips.push(`<span>${uiIcon('wind', '💨')}${windText(day.windAvgKmh, day.windDirDeg)}</span>`);
    const level = windLevel(day.windMaxKmh);
    if (level.key === 'strong' || level.key === 'veryStrong') {
      const css = level.key === 'veryStrong' ? 'very' : 'strong';
      chips.push(`<span class="chip-wind-${css}">${uiIcon('alert', '⚠️')}Viento ${level.label.toLowerCase()} · hasta ${day.windMaxKmh} km/h</span>`);
    }
    if (Number.isFinite(day.gustMaxKmh) && day.gustMaxKmh >= 50) chips.push(`<span>Ráfagas ${day.gustMaxKmh} km/h</span>`);
    const dayLevel = windLevel(day.windMaxKmh).key;
    const windClass = dayLevel === 'veryStrong' ? ' wind-very' : dayLevel === 'strong' ? ' wind-strong' : '';
    return `<li class="day${day.dateKey === current.dateKey ? ' is-today' : ''}${windClass}">
      <span class="day-name">${relativeDay(day.dateKey, current.dateKey)}${day.dateKey === current.dateKey || relativeDay(day.dateKey, current.dateKey) === 'Mañana' ? `<small>${shortDay(day.dateKey)}</small>` : ''}</span>
      <span class="day-emoji" role="img" aria-label="${day.conditions.label}">${weatherIcon(day.conditions)}</span>
      <div class="range">
        <span class="min">${degrees(day.minC)}</span>
        <div class="range-bar"><span class="range-fill" style="left:${left}%;width:${Math.min(width, 100 - left)}%"></span></div>
        <span class="max">${degrees(day.maxC)}</span>
      </div>
      <div class="day-meta">${chips.join('')}</div>
    </li>`;
  }).join('');
}

export function renderWindSummary({ daily, current }) {
  const el = $('wind-summary');
  const windiest = windiestDay(daily);
  el.classList.remove('is-strong', 'is-very');
  if (!windiest) { el.textContent = 'Sin datos de viento.'; return; }

  const level = windLevel(windiest.windMaxKmh);
  const strongDays = daily.filter(d => ['strong', 'veryStrong'].includes(windLevel(d.windMaxKmh).key));
  const day = relativeDay(windiest.dateKey, current.dateKey);
  const peak = Number.isFinite(windiest.windPeakHour) ? ` hacia las ${hourLabel(windiest.windPeakHour)}` : '';
  const gust = Number.isFinite(windiest.gustMaxKmh) ? ` (ráfagas de hasta ${windiest.gustMaxKmh} km/h)` : '';
  const headline = `Día más ventoso: <strong>${day}</strong>${peak}, ${windiest.windMaxKmh} km/h${gust}.`;
  const alert = strongDays.length
    ? ` ${uiIcon('alert', '⚠️', 'inline-icon')}${strongDays.length === 1 ? '1 día' : `${strongDays.length} días`} con viento fuerte o más.`
    : ' No se esperan días de viento fuerte.';
  if (level.key === 'veryStrong') el.classList.add('is-very');
  else if (level.key === 'strong') el.classList.add('is-strong');
  el.innerHTML = headline + alert;
}

export function renderAll(forecast, hourly, nowMs, days, latitude) {
  // Snow must respect the selected range (7 vs 14 days), like the daily list does.
  const lastDateKey = forecast.daily.length ? forecast.daily[forecast.daily.length - 1].dateKey : null;
  const inRange = lastDateKey ? hourly.filter(entry => entry.dateKey <= lastDateKey) : hourly;
  renderHero(forecast);
  renderOutfit(forecast);
  renderSnow(forecast, inRange, nowMs, forecast.daily.length || days, latitude);
  renderHourly(forecast);
  renderDaily(forecast);
  renderWindSummary(forecast);
}
