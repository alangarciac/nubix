// Daily wind chart: bars = strongest sustained wind (coloured by level),
// dots = peak gust, arrows = where the wind blows TOWARDS (dominant direction).
import { WIND_LEVELS, windLevel, compassLabel } from './weather.js';
import { shortDay, longDay } from './format.js';
import { htmlTooltip } from './chart-tooltip.js';
import { applyChartDefaults, bodyFontFamily } from './chart-defaults.js';

// Preloaded so the canvas can draw it; until it loads (or if it is missing)
// the arrows fall back to a vector shape.
const windArrowImage = new Image();
windArrowImage.addEventListener('load', () => { if (chart) chart.update('none'); });
windArrowImage.src = 'assets/ui/wind-arrow.png';
const ARROW_IMAGE_PX = 20;

const STRONG_LINE_KMH = 39;
const VERY_STRONG_LINE_KMH = 50;
const ARROW_BAND_PX = 34;

let chart = null;

export function destroyWindChart() {
  if (chart) chart.destroy();
  chart = null;
}

const palette = () => {
  const light = document.documentElement.dataset.theme === 'light';
  return {
    tick: light ? '#5c574f' : '#bdb9b0',
    grid: light ? 'rgba(43,40,36,0.08)' : 'rgba(241,240,236,0.07)',
    arrow: light ? '#2b2824' : '#f1f0ec',
    reference: light ? 'rgba(43,40,36,0.35)' : 'rgba(241,240,236,0.35)'
  };
};

function drawArrow(ctx, x, y, towardsDeg, color) {
  const size = 11;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((towardsDeg * Math.PI) / 180);
  if (windArrowImage.complete && windArrowImage.naturalWidth > 0) {
    ctx.drawImage(windArrowImage, -ARROW_IMAGE_PX / 2, -ARROW_IMAGE_PX / 2, ARROW_IMAGE_PX, ARROW_IMAGE_PX);
    ctx.restore();
    return;
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(0, -size / 2 + 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -size / 2 - 1);
  ctx.lineTo(-4.5, -size / 2 + 5);
  ctx.lineTo(4.5, -size / 2 + 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const directionArrowsPlugin = {
  id: 'windDirectionArrows',
  afterDatasetsDraw(c) {
    const directions = c.options.windDirections || [];
    const meta = c.getDatasetMeta(0);
    if (!meta || meta.hidden) return;
    const { arrow } = palette();
    meta.data.forEach((bar, i) => {
      const from = directions[i];
      if (!Number.isFinite(from)) return;
      // Meteorological direction is where the wind comes FROM; point the arrow downwind.
      drawArrow(c.ctx, bar.x, c.chartArea.top - ARROW_BAND_PX / 2, from + 180, arrow);
    });
  }
};

const thresholdLinesPlugin = {
  id: 'windThresholdLines',
  afterDatasetsDraw(c) {
    const { ctx, chartArea, scales } = c;
    const { reference } = palette();
    const lines = [
      { value: STRONG_LINE_KMH, label: 'Fuerte' },
      { value: VERY_STRONG_LINE_KMH, label: 'Muy fuerte' }
    ];
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = reference;
    ctx.fillStyle = reference;
    ctx.font = `11px ${bodyFontFamily()}`;
    ctx.textAlign = 'left';
    lines.forEach(({ value, label }) => {
      const y = scales.y.getPixelForValue(value);
      if (y < chartArea.top || y > chartArea.bottom) return;
      ctx.beginPath();
      ctx.moveTo(chartArea.left, y);
      ctx.lineTo(chartArea.right, y);
      ctx.stroke();
      ctx.fillText(label, chartArea.left + 4, y - 4);
    });
    ctx.restore();
  }
};

export function renderWindLegend() {
  const el = document.getElementById('wind-legend');
  el.innerHTML = WIND_LEVELS.map((level, i) => {
    const next = WIND_LEVELS[i + 1];
    const range = next ? `${level.min}–${next.min - 1}` : `${level.min}+`;
    return `<span class="wind-key"><span class="wind-swatch" style="background:${level.color}"></span>${level.label} <small>${range} km/h</small></span>`;
  }).join('') + '<span class="wind-key wind-key-note"><img class="legend-arrow" src="assets/ui/wind-arrow.png" alt="" width="128" height="128"> hacia dónde sopla · ● ráfaga máx.</span>';
}

export function renderWindChart(daily) {
  if (typeof Chart === 'undefined') return;
  applyChartDefaults();
  destroyWindChart();
  const colors = palette();

  chart = new Chart(document.getElementById('wind-chart'), {
    data: {
      labels: daily.map(d => shortDay(d.dateKey)),
      datasets: [
        {
          type: 'bar',
          label: 'Viento sostenido máx',
          data: daily.map(d => d.windMaxKmh),
          backgroundColor: daily.map(d => windLevel(d.windMaxKmh).color),
          borderRadius: 6,
          maxBarThickness: 34,
          order: 2
        },
        {
          type: 'line',
          label: 'Ráfaga máx',
          data: daily.map(d => d.gustMaxKmh),
          showLine: false,
          pointStyle: 'circle',
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: daily.map(d => windLevel(d.gustMaxKmh).color),
          pointBorderColor: colors.arrow,
          pointBorderWidth: 1.5,
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      windDirections: daily.map(d => d.windDirDeg),
      layout: { padding: { top: ARROW_BAND_PX } },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: htmlTooltip(index => {
          const day = daily[index];
          if (!day) return null;
          const sustained = windLevel(day.windMaxKmh);
          const gust = windLevel(day.gustMaxKmh);
          const rows = [];
          if (Number.isFinite(day.windMaxKmh)) {
            rows.push({ color: sustained.color, label: `Viento ${sustained.label.toLowerCase()}`, value: `${day.windMaxKmh} km/h` });
          }
          if (Number.isFinite(day.gustMaxKmh)) {
            rows.push({ color: gust.color, label: 'Ráfaga máx.', value: `${day.gustMaxKmh} km/h` });
          }
          const notes = [];
          if (Number.isFinite(day.windDirDeg)) {
            const towards = Math.round(day.windDirDeg + 180);
            notes.push(`<img class="chart-tooltip-arrow" src="assets/ui/wind-arrow.png" alt="" width="128" height="128" style="transform:rotate(${towards}deg)"> Del ${compassLabel(day.windDirDeg)} (${Math.round(day.windDirDeg)}°)`);
          }
          if (Number.isFinite(day.windPeakHour)) {
            notes.push(`Pico hacia las ${String(day.windPeakHour).padStart(2, '0')}h`);
          }
          return { title: longDay(day.dateKey), rows, notes };
        })
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: colors.tick, maxRotation: 70, autoSkip: false, font: { size: 10 } } },
        y: {
          beginAtZero: true,
          suggestedMax: 60,
          grid: { color: colors.grid },
          ticks: { color: colors.tick, callback: v => `${v}` },
          title: { display: true, text: 'km/h', color: colors.tick }
        }
      }
    },
    plugins: [directionArrowsPlugin, thresholdLinesPlugin]
  });
}
