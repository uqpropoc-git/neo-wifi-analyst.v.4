import { html } from '../utils.js';
import { t, getLanguage } from '../i18n.js';
import { demoBanner, emptyState, bandBadge, categoryBadge, toast, errorMessage, icon } from '../ui.js';
import { BANDS } from '../channel-engine.js';
import { buildPdf, createReportRecord, reasonText } from '../report.js';
import { put, kvGet, kvSet } from '../storage.js';
import { sync } from '../actions.js';

export async function saveReportRecord(ctx) {
  const record = createReportRecord(ctx.scan, ctx.analysis, getLanguage());
  await put('reports', record);
  if (!record.demo) {
    await kvSet('pendingReports', [...((await kvGet('pendingReports')) || []), record.id]);
    sync(ctx.settings);
  }
  toast(t('reportSaved'));
}

export function render(ctx) {
  const { main, analysis: a, scan, settings } = ctx;
  if (!scan) { main.innerHTML = String(emptyState()); return; }
  main.innerHTML = String(html`
    ${demoBanner(scan)}
    <section class="card health-strip">
      <div><h2>${t('healthScore')}</h2><p class="note">${t('noteHeuristic')}</p></div>
      <p class="big-number health-${a.health?.category || 'none'}">${a.health?.score ?? 'N/A'}<small> / 100</small></p>
      <strong>${a.health ? t(`health_${a.health.category}`) : ''}</strong>
    </section>
    <div class="actions">
      <button type="button" class="btn primary" id="pdfBtn">${icon('download')}${t('exportPdf')}</button>
      <button type="button" class="btn" id="saveBtn">${t('saveReport')}</button>
    </div>
    ${BANDS.map((band) => {
      const rec = a.recommendations[band];
      return html`<section>
        <h2 class="section-title">${bandBadge(band)}</h2>
        ${!rec.detected ? html`<p class="card">${t('noApBand')}</p>` : !rec.list.length ? html`<p class="card">${t('noChannelWidth')}</p>` : html`
        <div class="grid three">${rec.list.map((item, i) => html`
          <article class="card rec ${i === 0 ? 'best' : ''}">
            <p class="rank">${t(['rankBest', 'rankAlt', 'rankBackup'][i])}</p>
            <p class="rec-channel">${t('channel')} ${item.channel}</p>
            <p>${item.channelWidth} MHz · ${t('score')} <strong>${item.score}/100</strong></p>
            <p>${categoryBadge(item.category)}</p>
            <h3>${t('reason')}</h3><ul>${item.reasons.map((r) => html`<li>${reasonText(r)}</li>`)}</ul>
          </article>`)}</div>`}
      </section>`;
    })}
    <p class="note">${t('noteIndoor')} ${a.estimated.width ? t('noteWidth') : ''}</p>`);

  main.querySelector('#pdfBtn').addEventListener('click', () => {
    try { buildPdf(scan, a, settings).save(`neo-wifi-report-${scan.id}.pdf`); } catch (error) { toast(errorMessage(error), 'error'); }
  });
  main.querySelector('#saveBtn').addEventListener('click', () => saveReportRecord(ctx).catch((e) => toast(errorMessage(e), 'error')));
}
