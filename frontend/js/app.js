// Titik masuk bersama: memuat pengaturan, membangun kerangka, menjalankan halaman.
import { html } from './utils.js';
import { t, setLanguage } from './i18n.js';
import { loadSettings, applyTheme } from './settings.js';
import { lastScan, persistent } from './storage.js';
import { renderShell, toast, errorMessage, kvList, scanTime } from './ui.js';
import { detectCapabilities } from './scanner.js';
import { getDeviceInfo } from './device.js';
import { analyze, runScan, runDemo, openImport, sync } from './actions.js';

const page = document.body.dataset.page;

function updateStatus(ctx) {
  const pill = document.getElementById('statusPill');
  const demo = ctx.settings.demoMode || ctx.settings.scannerMode === 'demo';
  const [key, kind] = !navigator.onLine ? ['statusOffline', 'warn']
    : demo ? ['statusDemo', 'warn']
      : detectCapabilities().bridge ? ['statusReady', 'ok'] : ['statusNoScanner', 'idle'];
  pill.textContent = t(key);
  pill.className = `status-pill ${kind}`;
}

async function boot() {
  const settings = await loadSettings();
  setLanguage(settings.language);
  applyTheme(settings.theme);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(ctx.settings.theme));
  document.title = `${t(`nav_${page}`)} · NEO WiFi Analyst`;
  renderShell(page);

  const main = document.getElementById('main');
  const view = await import(`./pages/${page}.js`);
  const ctx = {
    settings,
    main,
    scan: null,
    analysis: null,
    async rerender() {
      ctx.scan = await lastScan();
      ctx.analysis = ctx.scan ? analyze(ctx.settings)(ctx.scan.networks || []) : null;
      await view.render(ctx);
      updateStatus(ctx);
      const device = getDeviceInfo();
      document.getElementById('userPanel').innerHTML = String(html`${kvList([
        [t('userName').split(' (')[0], ctx.settings.userName], [t('device'), `${device.os} · ${device.browser}`], [t('lastScan'), scanTime(ctx.scan)],
      ])}<a class="btn" href="settings.html">${t('nav_settings')}</a>`);
    },
  };

  const actions = { scan: () => runScan(ctx), demo: () => runDemo(ctx), import: () => openImport(ctx), refresh: () => ctx.rerender() };
  document.addEventListener('click', async (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (!actions[action]) return;
    try { await actions[action](); } catch (error) { toast(errorMessage(error), 'error'); }
  });
  document.getElementById('refreshBtn').addEventListener('click', () => ctx.rerender());

  await ctx.rerender();
  if (!persistent) toast(t('storageVolatile'), 'error');

  const syncAndRefresh = async () => { if (await sync(ctx.settings)) await ctx.rerender(); };
  window.addEventListener('online', () => { updateStatus(ctx); syncAndRefresh(); });
  window.addEventListener('offline', () => updateStatus(ctx));
  syncAndRefresh();

  if (settings.autoRefresh && detectCapabilities().bridge && !settings.demoMode) {
    const seconds = Math.max(30, Number(settings.scanInterval) || 60);
    setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) runScan(ctx); }, seconds * 1000);
  }
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('service-worker.js').catch((error) => console.warn('[sw]', error));
}

boot().catch((error) => {
  console.error(error);
  document.getElementById('main').textContent = 'Aplikasi gagal dimuat. Muat ulang halaman. / The app failed to load.';
});
