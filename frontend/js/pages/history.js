import { html, formatDate, formatTime, show } from '../utils.js';
import { t, getLanguage } from '../i18n.js';
import { emptyState, toast, errorMessage } from '../ui.js';
import { listScans, get, put, remove, kvSet } from '../storage.js';
import { call } from '../api.js';
import { apiConfig } from '../settings.js';
import { analyze, sync } from '../actions.js';
import { normalizeNetwork } from '../wifi-analyzer.js';

/** Menambahkan scan dari server yang belum ada di perangkat ini. */
async function fetchFromServer(settings) {
  const rows = await call(settings, 'getScans', { limit: 50 });
  let added = 0;
  for (const row of rows) {
    if (await get('scans', row.id)) continue;
    const full = await call(settings, 'getScan', { id: row.id });
    await put('scans', {
      id: full.id, timestamp: full.timestamp, source: full.source || 'server', demo: false, synced: true,
      duration: full.scanDuration, domain: full.domain || settings.domain, deviceId: full.deviceId, device: full.device || {},
      networks: full.networks.map((n) => normalizeNetwork({ ...n, channelWidth: n.width }, full.source || 'server', full.timestamp)),
    });
    added += 1;
  }
  return added;
}

async function deleteScan(ctx, id) {
  const scan = await get('scans', id);
  if (!scan || !confirm(t('confirmDelete'))) return;
  let message = t('deleted');
  if (scan.synced) {
    if (apiConfig(ctx.settings).adminToken) await call(ctx.settings, 'deleteScan', { id }, { admin: true });
    else message = t('deletedLocalOnly');
  }
  await remove('scans', id);
  await kvSet('lastScanId', null);
  toast(message);
  await ctx.rerender();
}

export async function render(ctx) {
  const { main, settings } = ctx;
  const scans = await listScans();
  const lang = getLanguage();
  const headers = ['scanId', 'date', 'time', 'networks', 'band24', 'band5', 'band6', 'bestChannel', 'status'];
  main.innerHTML = String(html`
    <div class="actions"><button type="button" class="btn" data-run="sync">${t('syncNow')}</button><button type="button" class="btn" data-run="fetch">${t('fetchServer')}</button></div>
    ${scans.length ? html`<section class="card"><table class="net-table">
      <thead><tr>${headers.map((h) => html`<th scope="col">${t(h)}</th>`)}<th scope="col"></th></tr></thead>
      <tbody>${scans.map((s) => {
        const a = analyze(settings)(s.networks || []);
        const best = Object.entries(a.recommendations).filter(([, r]) => r.detected && r.best).map(([b, r]) => `${b}G: ${r.best.channel}`).join(' · ');
        const values = [s.id, formatDate(s.timestamp, lang), formatTime(s.timestamp, lang), a.total, a.band24, a.band5, a.band6, show(best),
          html`<span class="badge ${s.demo ? 'int-medium' : s.synced ? 'int-low' : ''}">${t(s.demo ? 'demo' : s.synced ? 'synced' : 'localOnly')}</span>`];
        return html`<tr>${values.map((v, i) => html`<td data-label="${t(headers[i])}">${v}</td>`)}
          <td class="row-actions"><button type="button" class="btn small primary" data-view="${s.id}">${t('viewReport')}</button>
          <button type="button" class="btn small" data-delete="${s.id}">${t('delete')}</button></td></tr>`;
      })}</tbody></table></section>` : emptyState()}`);

  main.onclick = async (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    try {
      if (button.dataset.view) {
        await kvSet('lastScanId', button.dataset.view);
        location.href = 'reports.html';
      } else if (button.dataset.delete) await deleteScan(ctx, button.dataset.delete);
      else if (button.dataset.run) {
        button.disabled = true;
        if (button.dataset.run === 'sync') {
          if (!apiConfig(settings).url) throw new Error('NOT_CONFIGURED');
          toast(t('syncDone', { n: await sync(settings, { quiet: false }) }));
        } else toast(t('fetched', { n: await fetchFromServer(settings) }));
        await ctx.rerender();
      }
    } catch (error) {
      toast(errorMessage(error), 'error');
      button.disabled = false;
    }
  };
}
