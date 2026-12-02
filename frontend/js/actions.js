// Alur scan, impor, dan penyimpanan hasil. Dipakai oleh semua halaman.
import { html } from './utils.js';
import { t } from './i18n.js';
import { openModal, toast, errorMessage, demoBanner } from './ui.js';
import { detectCapabilities, scanWithBridge, demoScan } from './scanner.js';
import { parseScan } from './parsers.js';
import { analyzeNetworks } from './wifi-analyzer.js';
import { analysisOptions } from './settings.js';
import { saveScan, kvGet } from './storage.js';
import { getDeviceId, getDeviceInfo } from './device.js';
import { syncPending, canSync } from './api.js';
import { uid } from './utils.js';

export const analyze = (settings) => (networks) => analyzeNetworks(networks, analysisOptions(settings));

const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 120));

export async function sync(settings, { quiet = true } = {}) {
  try {
    return await syncPending(settings, analyze(settings));
  } catch (error) {
    if (!quiet) toast(errorMessage(error), 'error');
    else console.warn('[sync]', error);
    return 0;
  }
}

export async function storeScan(ctx, { networks, source, duration = 0, demo = false, device = null }) {
  const info = getDeviceInfo();
  const scan = {
    id: uid('scan'),
    timestamp: new Date().toISOString(),
    source,
    demo,
    duration,
    domain: ctx.settings.domain,
    deviceId: await getDeviceId(),
    device: { os: info.os, browser: info.browser, type: info.deviceType, ...device },
    location: (await kvGet('location')) || null,
    networks,
    synced: false,
  };
  await saveScan(scan);
  if (!demo && canSync(ctx.settings)) {
    sync(ctx.settings, { quiet: false }).then((n) => { if (n) ctx.rerender(); });
  }
  await ctx.rerender();
  return scan;
}

/** Modal progres. Setiap langkah mencerminkan tahap yang benar-benar dijalankan. */
async function withProgress(ctx, job) {
  const steps = ['stepScan', 'stepAnalyze', 'stepInterference', 'stepRecommend'];
  const dialog = openModal(t('scanning'), html`
    <progress max="4" value="0" aria-label="${t('scanning')}"></progress>
    <ol class="steps">${steps.map((s) => html`<li>${t(s)}</li>`)}</ol>`);
  const mark = async (i) => {
    dialog.querySelector('progress').value = i;
    dialog.querySelectorAll('.steps li').forEach((li, n) => li.className = n < i ? 'done' : n === i ? 'active' : '');
    await nextFrame();
  };
  try {
    const started = performance.now();
    await mark(0);
    const result = await job();
    await mark(1);
    const analysis = analyze(ctx.settings)(result.networks);
    await mark(2);
    await mark(3);
    const scan = await storeScan(ctx, { ...result, duration: Math.round(performance.now() - started) });
    if (!dialog.isConnected) return scan;
    dialog.querySelector('h2').textContent = t('scanComplete');
    dialog.querySelector('.modal-body').innerHTML = String(html`
      ${demoBanner(scan)}
      ${result.cached ? html`<div class="banner warn">${t('cachedResult')}</div>` : ''}
      <p class="big-number">${analysis.total}</p><p class="center">${t('totalNetworks')}</p>
      ${analysis.total ? '' : html`<p class="center">${t('noNetworks')}</p>`}
      <div class="actions center"><a class="btn primary" href="networks.html">${t('viewResults')}</a></div>`);
    return scan;
  } catch (error) {
    dialog.close();
    toast(errorMessage(error), 'error');
    return null;
  }
}

export const runDemo = (ctx) => withProgress(ctx, async () => ({ networks: demoScan(), source: 'demo', demo: true }));

export async function runScan(ctx) {
  const { settings } = ctx;
  if (settings.demoMode || settings.scannerMode === 'demo') return runDemo(ctx);
  if (settings.scannerMode === 'import') return openImport(ctx);
  if (!detectCapabilities().bridge) {
    const dialog = openModal(t('startScan'), html`<p>${t('noScanner')}</p>
      <div class="actions"><button class="btn primary" data-choice="import">${t('importScan')}</button>
      <button class="btn" data-choice="demo">${t('demoScan')}</button></div>`);
    dialog.addEventListener('click', (e) => {
      const choice = e.target.closest('[data-choice]')?.dataset.choice;
      if (!choice) return;
      dialog.close();
      if (choice === 'import') openImport(ctx); else runDemo(ctx);
    });
    return null;
  }
  return withProgress(ctx, async () => {
    const result = await scanWithBridge();
    return { networks: result.networks, source: 'android', device: result.device, cached: result.cached };
  });
}

export function openImport(ctx) {
  const dialog = openModal(t('importTitle'), html`
    <p>${t('importHelp')}</p>
    <label class="field">${t('chooseFile')}<input type="file" accept=".txt,.csv,.json,.log,text/plain,application/json,text/csv"></label>
    <label class="field">${t('pasteHere')}<textarea rows="8" spellcheck="false"></textarea></label>
    <div class="actions"><button class="btn primary" data-run>${t('analyzeImport')}</button></div>`);
  const area = dialog.querySelector('textarea');
  dialog.querySelector('input[type=file]').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 1_000_000) { toast(t('err_IMPORT_FORMAT'), 'error'); return; }
    const buffer = await file.arrayBuffer();
    const head = new Uint8Array(buffer.slice(0, 2));
    // PowerShell lama menulis UTF-16 saat memakai operator ">".
    const encoding = head[0] === 0xff && head[1] === 0xfe ? 'utf-16le' : 'utf-8';
    area.value = new TextDecoder(encoding).decode(buffer);
  });
  dialog.querySelector('[data-run]').addEventListener('click', async () => {
    try {
      const parsed = parseScan(area.value);
      dialog.close();
      if (parsed.skipped) toast(t('skippedRows', { n: parsed.skipped }));
      await withProgress(ctx, async () => ({ networks: parsed.networks, source: parsed.demo ? 'demo' : 'import', demo: parsed.demo }));
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });
  return null;
}
