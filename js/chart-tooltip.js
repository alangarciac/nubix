// Shared HTML tooltip for Chart.js: styled with the page's CSS (css/app.css)
// instead of the default canvas tooltip, so it follows the theme and fonts.

const escapeHtml = text => String(text).replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

function getTooltipElement(chart) {
  const host = chart.canvas.parentNode;
  let el = host.querySelector(':scope > .chart-tooltip');
  if (!el) {
    el = document.createElement('div');
    el.className = 'chart-tooltip';
    el.setAttribute('role', 'tooltip');
    host.appendChild(el);
  }
  return el;
}

/**
 * @param {(dataIndex:number) => {title:string, rows:{color:string,label:string,value:string}[], notes?:string[]}} buildContent
 * `notes` are trusted HTML snippets built by the caller; titles and labels are escaped here.
 */
export function htmlTooltip(buildContent) {
  return {
    enabled: false,
    external({ chart, tooltip }) {
      const el = getTooltipElement(chart);
      if (tooltip.opacity === 0 || !tooltip.dataPoints?.length) {
        el.classList.remove('is-visible');
        return;
      }

      const content = buildContent(tooltip.dataPoints[0].dataIndex);
      if (!content) {
        el.classList.remove('is-visible');
        return;
      }

      el.innerHTML = `
        <div class="chart-tooltip-title">${escapeHtml(content.title)}</div>
        ${content.rows.map(row => `
          <div class="chart-tooltip-row">
            <span class="chart-tooltip-dot" style="background:${row.color}"></span>
            <span class="chart-tooltip-label">${escapeHtml(row.label)}</span>
            <span class="chart-tooltip-value">${escapeHtml(row.value)}</span>
          </div>`).join('')}
        ${(content.notes || []).map(note => `<div class="chart-tooltip-note">${note}</div>`).join('')}`;

      // Measure after filling, then keep the box inside the chart horizontally.
      const maxLeft = Math.max(0, chart.width - el.offsetWidth);
      const left = Math.min(maxLeft, Math.max(0, tooltip.caretX - el.offsetWidth / 2));
      const above = tooltip.caretY - el.offsetHeight - 14;
      const preferred = above >= 0 ? above : tooltip.caretY + 14;
      // Never spill outside the chart's box (it would cover the card below).
      const maxTop = Math.max(0, chart.height - el.offsetHeight);
      el.style.left = `${left}px`;
      el.style.top = `${Math.min(maxTop, Math.max(0, preferred))}px`;
      el.classList.add('is-visible');
    }
  };
}
