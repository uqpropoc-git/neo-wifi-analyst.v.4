import { html, show, formatDateTime } from '../utils.js';
import { t, getLanguage } from '../i18n.js';
import { demoBanner, emptyState, actionBar, bandBadge, categoryBadge, scanTime, kvList, toast } from '../ui.js';
import { spectrumChart, signalBars } from '../charts.js';
import { kvSet, kvGet, listScans } from '../storage.js';
import { lineChart } from '../charts.js';
import { analyze } from '../actions.js';
import { BANDS } from '../channel-engine.js';

let selectedBand = null;

const stat = (label, value, cls = '') => html`<article class="card stat ${cls}"><p>${label}</p><strong>${value}</strong></article>`;

export async function render(ctx) {
  const { scan, analysis: a, settings, main } = ctx;
  if (!scan) { main.innerHTML = String(html`${actionBar()}${emptyState()}`); return; }
  const lang = getLanguage();
  const bandsWithData = BANDS.filter((b) => a.recommendations[b].detected);
  if (!bandsWithData.includes(selectedBand)) selectedBand = bandsWithData[0] || '2.4';
  const best = bandsWithData.map((b) => a.recommendations[b].best).filter(Boolean);
  const history = (await listScans()).filter((s) => s.networks && Boolean(s.demo) === Boolean(scan.demo)).slice(0, 15).reverse();
  const location = await kvGet('location');
  const health = a.health;

  main.innerHTML = String(html`
    ${demoBanner(scan)}
    ${actionBar()}
    <div class="hero">
      <section class="card health" aria-label="${t('healthScore')}">
        <h2>${t('healthScore')}</h2>
        <div class="gauge health-${health?.category || 'none'}" style="--value:${health?.score || 0}">
          <span><strong>${health?.score ?? 'N/A'}</strong><small>/ 100</small></span></div>
        <p class="health-label">${health ? t(`health_${health.category}`) : 'N/A'}</p>
      </section>
      <section class="card spectrum">
        <div class="card-head"><h2>${t('channelMap')}</h2>
          <div class="segmented" role="group" aria-label="${t('filterBand')}">${bandsWithData.map((b) => html`<button type="button" data-band="${b}" aria-pressed="${String(b === selectedBand)}">${b} GHz</button>`)}</div></div>
        ${spectrumChart(a.networks, selectedBand, { domain: settings.domain, custom: settings.custom, label: `${t('channelMap')} ${selectedBand} GHz`, hidden: t('hidden') })}
      </section>
    </div>
    <div class="grid stats">
      ${stat(t('totalNetworks'), a.total)}
      ${stat(t('band24'), a.band24, 'accent-24')}
      ${stat(t('band5'), a.band5, 'accent-5')}
      ${stat(t('band6'), a.band6, 'accent-6')}
      ${stat(t('avgRssi'), show(a.averageRssi, ' dBm'))}
      ${stat(t('highInterference'), a.interference.high, a.interference.high ? 'alert' : '')}
    </div>
    <div class="grid two">
      <section class="card">
        <div class="card-head"><h2>${t('bestChannel')}</h2><a href="recommendations.html">${t('viewAll')}</a></div>
        ${best.length ? html`<ul class="best-list">${best.map((r) => html`<li>${bandBadge(r.band)}<strong>CH ${r.channel}</strong><span>${r.score}/100</span>${categoryBadge(r.category)}</li>`)}</ul>` : html`<p>N/A</p>`}
      </section>
      <section class="card">
        <h2>${t('scanStatus')}</h2>
        ${kvList([
          [t('scanStatus'), scan.demo ? t('demo') : t('complete')],
          [t('lastScan'), scanTime(scan)],
          [t('source'), t(`source_${scan.source}`)],
          [t('device'), [scan.device?.model, scan.device?.os, scan.device?.browser].filter(Boolean).join(' · ')],
          [t('location'), location ? `${location.lat}, ${location.lon}` : html`<button class="btn small" type="button" id="locationBtn">${t('allowLocation')}</button>`],
        ])}
        <p class="note">${t('locationNote')}</p>
      </section>
      <section class="card">
        <div class="card-head"><h2>${t('signalStrength')}</h2><a href="networks.html">${t('viewAll')}</a></div>
        ${signalBars(a.networks, { hidden: t('hidden'), limit: 8 })}
      </section>
      <section class="card">
        <h2>${t('trend')}</h2>
        <h3>${t('trendHealth')}</h3>
        ${lineChart(history.map((s) => ({ label: formatDateTime(s.timestamp, lang).slice(-5), value: analyze(settings)(s.networks).health?.score ?? 0 })), { min: 0, max: 100, label: t('trendHealth') })}
        <h3>${t('trendNetworks')}</h3>
        ${lineChart(history.map((s) => ({ label: formatDateTime(s.timestamp, lang).slice(-5), value: s.networks.length })), { min: 0, label: t('trendNetworks') })}
      </section>
    </div>`);

  main.querySelectorAll('[data-band]').forEach((button) =>
    button.addEventListener('click', () => { selectedBand = button.dataset.band; render(ctx); }));
  main.querySelector('#locationBtn')?.addEventListener('click', () => {
    if (!navigator.geolocation) { toast(t('locationDenied'), 'error'); return; }
    navigator.geolocation.getCurrentPosition(async (position) => {
      await kvSet('location', { lat: position.coords.latitude.toFixed(3), lon: position.coords.longitude.toFixed(3) });
      render(ctx);
    }, () => toast(t('locationDenied'), 'error'), { timeout: 10000 });
  });
}
