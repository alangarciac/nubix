// Temperature / humidity line chart (Chart.js is loaded from the CDN).

import { htmlTooltip } from './chart-tooltip.js';
import { applyChartDefaults } from './chart-defaults.js';
import { longDay } from './format.js';

const SERIES = [
  { key: 'max', label: 'Máx', visible: true },
  { key: 'min', label: 'Mín', visible: true },
  { key: 'humidity', label: 'Humedad', visible: false }
];

const visibility = Object.fromEntries(SERIES.map(s => [s.key, s.visible]));
let chart = null;

function lerpColor(stops, value) {
  const clamped = Math.max(stops[0].at, Math.min(stops[stops.length - 1].at, value));
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (clamped >= a.at && clamped <= b.at) {
      const t = (clamped - a.at) / Math.max(1, b.at - a.at);
      const rgb = a.rgb.map((c, k) => Math.round(c + (b.rgb[k] - c) * t));
      return `rgb(${rgb.join(',')})`;
    }
  }
  return `rgb(${stops[0].rgb.join(',')})`;
}

const MAX_STOPS = [
  { at: 10, rgb: [255, 235, 59] }, { at: 20, rgb: [255, 193, 7] }, { at: 28, rgb: [255, 152, 0] },
  { at: 35, rgb: [255, 87, 34] }, { at: 45, rgb: [229, 57, 53] }
];
const MIN_STOPS = [
  { at: -10, rgb: [21, 101, 192] }, { at: 0, rgb: [33, 150, 243] },
  { at: 10, rgb: [79, 195, 247] }, { at: 25, rgb: [129, 212, 250] }
];

export const temperatureColorMax = tempC => lerpColor(MAX_STOPS, tempC);
export const temperatureColorMin = tempC => lerpColor(MIN_STOPS, tempC);

export function renderLegend(onChange) {
  const legend = document.getElementById('legend');
  legend.innerHTML = SERIES.map(s =>
    `<button type="button" data-series="${s.key}" aria-pressed="${visibility[s.key]}">${s.label}</button>`
  ).join('');
  legend.onclick = event => {
    const button = event.target.closest('button[data-series]');
    if (!button) return;
    const key = button.dataset.series;
    visibility[key] = !visibility[key];
    button.setAttribute('aria-pressed', String(visibility[key]));
    onChange();
  };
}

export function destroyChart() {
  if (chart) chart.destroy();
  chart = null;
}

export function renderChart(daily, shortDayLabel) {
  if (typeof Chart === 'undefined') return;
  applyChartDefaults();
  destroyChart();
  const light = document.documentElement.dataset.theme === 'light';
  const tick = light ? '#5c574f' : '#bdb9b0';
  const grid = light ? 'rgba(43,40,36,0.08)' : 'rgba(241,240,236,0.07)';

  const lineFor = (key, label, data, colorFor, dash) => ({
    label, data, hidden: !visibility[key], tension: 0.3, borderWidth: 3, borderDash: dash,
    pointRadius: 3, pointHoverRadius: 6, yAxisID: 'y',
    borderColor: colorFor,
    pointBackgroundColor: colorFor,
    segment: { borderColor: ctx => colorFor({ parsed: ctx.p1.parsed }) }
  });
  const colorMax = ctx => temperatureColorMax(ctx.parsed?.y ?? 20);
  const colorMin = ctx => temperatureColorMin(ctx.parsed?.y ?? 5);

  chart = new Chart(document.getElementById('chart'), {
    type: 'line',
    data: {
      labels: daily.map(d => shortDayLabel(d.dateKey)),
      datasets: [
        lineFor('max', 'Máxima °C', daily.map(d => d.maxC), colorMax, []),
        lineFor('min', 'Mínima °C', daily.map(d => d.minC), colorMin, [6, 5]),
        {
          label: 'Humedad %', data: daily.map(d => d.rhAvg), hidden: !visibility.humidity, yAxisID: 'y1',
          borderColor: '#8fb09f', backgroundColor: '#8fb09f', tension: 0.3, borderWidth: 2, pointRadius: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: htmlTooltip(index => {
          const day = daily[index];
          if (!day) return null;
          const rows = [];
          if (visibility.max && Number.isFinite(day.maxC)) {
            rows.push({ color: temperatureColorMax(day.maxC), label: 'Máxima', value: `${day.maxC.toFixed(1)}°` });
          }
          if (visibility.min && Number.isFinite(day.minC)) {
            rows.push({ color: temperatureColorMin(day.minC), label: 'Mínima', value: `${day.minC.toFixed(1)}°` });
          }
          if (visibility.humidity && Number.isFinite(day.rhAvg)) {
            rows.push({ color: '#8fb09f', label: 'Humedad', value: `${Math.round(day.rhAvg)}%` });
          }
          return { title: longDay(day.dateKey), rows };
        })
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: tick, maxRotation: 60, autoSkip: true } },
        y: { grid: { color: grid }, ticks: { color: tick, callback: v => `${v}°` } },
        y1: { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, ticks: { color: tick, callback: v => `${v}%` } }
      }
    }
  });
}

export function refreshChartVisibility() {
  if (!chart) return;
  chart.data.datasets.forEach((dataset, i) => {
    chart.setDatasetVisibility(i, visibility[SERIES[i].key]);
  });
  chart.update();
}
