// Chart.js draws on a canvas, so it does not inherit the page's CSS fonts.
// Point it at the same body font stack so axis labels match the rest of the site.

export function bodyFontFamily() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--font-body').trim();
  return value || 'system-ui, sans-serif';
}

export function applyChartDefaults() {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.font.family = bodyFontFamily();
}
