import { html, formatDateTime } from '../utils.js';
import { t, getLanguage } from '../i18n.js';
import { demoBanner, emptyState, toast, errorMessage, icon, bandBadge } from '../ui.js';
import { getAll, get, remove } from '../storage.js';
import { buildPdf, summarize, reasonText } from '../report.js';
import { BANDS } from '../channel-engine.js';
import { analyze } from '../actions.js';
import { saveReportRecord } from './recommendations.js';

export async function render(ctx) {
  const { main, scan, analysis: a, settings } = ctx;
  const reports = (await getAll('reports')).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  const summary = scan ? summarize(scan, a) : null;
  main.innerHTML = String(html`
    ${scan ? html`${demoBanner(scan)}
    <section class="card report-preview">
      <div class="card-head"><div><h2>${t('reportTitle')}</h2><p class="note">${scan.id} · ${formatDateTime(scan.timestamp, getLanguage())}</p></div></div>
      <h3>${t('executiveSummary')}</h3><p>${summary.summary}</p>
      <h3>${t('recommendations')}</h3>
      ${BANDS.filter((b) => a.recommendations[b].detected && a.recommendations[b].best).map((b) => {
        const best = a.recommendations[b].best;
        return html`<p>${bandBadge(b)} <strong>${t('channel')} ${best.channel}</strong> (${best.score}/100): ${best.reasons.map(reasonText).join('; ')}.</p>`;
      })}
      <div class="actions"><button type="button" class="btn primary" data-pdf="${scan.id}">${icon('download')}${t('exportPdf')}</button>
      <button type="button" class="btn" data-save>${t('saveReport')}</button></div>
    </section>` : emptyState()}
    <section class="card"><h2>${t('nav_reports')}</h2>
      ${reports.length ? html`<ul class="report-list">${reports.map((r) => html`<li>
        <div><strong>${r.title}</strong><p>${r.summary}</p><p class="note">${r.recommendation} · ${t(r.demo ? 'demo' : r.synced ? 'synced' : 'localOnly')}</p></div>
        <div class="row-actions"><button type="button" class="btn small" data-pdf="${r.scanId}">${t('exportPdf')}</button>
        <button type="button" class="btn small" data-delete="${r.id}">${t('delete')}</button></div></li>`)}</ul>` : html`<p>${t('noReports')}</p>`}
    </section>`);

  main.onclick = async (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    try {
      if (button.dataset.pdf) {
        const target = await get('scans', button.dataset.pdf);
        if (!target) { toast(t('noData'), 'error'); return; }
        buildPdf(target, analyze(settings)(target.networks), settings).save(`neo-wifi-report-${target.id}.pdf`);
      } else if (button.hasAttribute('data-save')) { await saveReportRecord(ctx); await render(ctx); }
      else if (button.dataset.delete && confirm(t('confirmDelete'))) { await remove('reports', button.dataset.delete); await render(ctx); }
    } catch (error) { toast(errorMessage(error), 'error'); }
  };
}
