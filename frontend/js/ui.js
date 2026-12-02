// Komponen antarmuka: ikon, kerangka halaman, modal, toast, badge, aksi scan.
import { html, raw, show, formatDateTime } from './utils.js';
import { t, getLanguage } from './i18n.js';

// Ikon garis 24x24, digambar sendiri agar tidak butuh CDN.
const ICONS = {
  dashboard: 'M4 4h7v7H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 13h7v7H4z',
  scanner: 'M2 9a15 15 0 0 1 20 0M5 12.5a10.5 10.5 0 0 1 14 0M8.5 16a5.5 5.5 0 0 1 7 0M12 20h.01',
  networks: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  channels: 'M2 19h20M3 19c2 0 2-11 5-11s3 11 5 11M10 19c2 0 2-14 5-14s3 14 5 14',
  recommendations: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.2 6.1-.8z',
  device: 'M4 5h16v11H4zM2 20h20M9 16v4M15 16v4',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2',
  reports: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  settings: 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0M14 4v4M6 10v4M16 16v4',
  about: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  refresh: 'M20 11a8 8 0 0 0-14.3-4.9L3 9M3 4v5h5M4 13a8 8 0 0 0 14.3 4.9L21 15M21 20v-5h-5',
  menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6L6 18',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', play: 'M7 4l13 8-13 8z', download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
};

export const icon = (name) => raw(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${ICONS[name]}"/></svg>`);

export const NAV = ['dashboard', 'scanner', 'networks', 'channels', 'recommendations', 'device', 'history', 'reports', 'settings', 'about'];

export const bandBadge = (band) =>
  band ? html`<span class="badge band-${band.replace('.', '')}">${band} GHz</span>` : html`<span class="badge">N/A</span>`;
export const signalBadge = (level) =>
  level ? html`<span class="badge lvl-${level}">${t(`sig_${level}`)}</span>` : html`<span class="badge">N/A</span>`;
export const interferenceBadge = (level) => html`<span class="badge int-${level}">${t(`int_${level}`)}</span>`;
export const categoryBadge = (category) => html`<span class="badge cat-${category}">${t(`cat_${category}`)}</span>`;

export const rssiText = (net) => (net.rssi === null ? 'N/A' : `${net.rssi} dBm${net.rssiEstimated ? ' *' : ''}`);

export function renderShell(page) {
  const links = NAV.map((id) => html`<a href="${id}.html"${id === page ? raw(' aria-current="page"') : ''}>${icon(id)}<span>${t(`nav_${id}`)}</span></a>`);
  const bottom = ['dashboard', 'scanner', 'networks', 'recommendations'];
  document.body.insertAdjacentHTML('afterbegin', String(html`
    <a class="skip-link" href="#main">${t('skip')}</a>
    <aside class="sidebar" id="sidebar">
      <div class="brand"><img src="assets/icons/icon.svg" alt="" width="36" height="36"><div><strong>NEO WiFi Analyst</strong><small>${t('tagline')}</small></div></div>
      <nav aria-label="${t('menu')}">${links}</nav>
    </aside>
    <div class="scrim" id="scrim" hidden></div>
    <header class="topbar">
      <button class="icon-btn menu-btn" id="menuBtn" aria-label="${t('menu')}" aria-expanded="false" aria-controls="sidebar">${icon('menu')}</button>
      <div class="page-title"><h1>${page === 'dashboard' ? 'NEO WiFi Analyst' : t(`nav_${page}`)}</h1>
        <p>${page === 'dashboard' ? t('tagline') : 'NEO WiFi Analyst'}</p></div>
      <span class="status-pill" id="statusPill" role="status"></span>
      <form class="top-search" role="search" action="networks.html">
        ${icon('search')}<input type="search" name="q" aria-label="${t('searchPlaceholder')}" placeholder="${t('searchPlaceholder')}">
      </form>
      <button class="icon-btn" id="refreshBtn" aria-label="${t('refresh')}" title="${t('refresh')}">${icon('refresh')}</button>
      <button class="btn primary" data-action="scan">${icon('scanner')}<span>${t('scan')}</span></button>
      <details class="user-menu"><summary class="icon-btn" aria-label="${t('userMenu')}">${icon('user')}</summary><div class="menu-panel" id="userPanel"></div></details>
    </header>
    <nav class="bottom-nav" aria-label="${t('menu')}">
      ${bottom.map((id) => html`<a href="${id}.html"${id === page ? raw(' aria-current="page"') : ''}>${icon(id)}<span>${t(`nav_${id}`)}</span></a>`)}
      <button type="button" id="moreBtn">${icon('menu')}<span>${t('menu')}</span></button>
    </nav>
    <div class="toasts" id="toasts" aria-live="polite"></div>`));

  const sidebar = document.getElementById('sidebar');
  const scrim = document.getElementById('scrim');
  const toggle = (open) => {
    sidebar.classList.toggle('open', open);
    scrim.hidden = !open;
    document.getElementById('menuBtn').setAttribute('aria-expanded', String(open));
    if (open) sidebar.querySelector('a').focus();
  };
  document.getElementById('menuBtn').addEventListener('click', () => toggle(!sidebar.classList.contains('open')));
  document.getElementById('moreBtn').addEventListener('click', () => toggle(true));
  scrim.addEventListener('click', () => toggle(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
}

export function toast(message, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), 6000);
}

export const errorMessage = (error) => {
  const code = error?.code || error?.message;
  const message = t(`err_${code}`);
  if (message !== `err_${code}`) return message;
  console.error(error);
  return t('err_GENERIC');
};

/** Dialog modal native: fokus terkunci dan Escape menutup. */
export function openModal(title, body) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = String(html`<header><h2>${title}</h2><button class="icon-btn" data-close aria-label="${t('close')}">${icon('close')}</button></header><div class="modal-body">${body}</div>`);
  document.body.append(dialog);
  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return dialog;
}

export const demoBanner = (scan) => (scan?.demo ? html`<div class="banner demo" role="note"><strong>${t('demoBanner')}</strong></div>` : '');

export const emptyState = (message = t('noData')) => html`
  <section class="card empty">${icon('scanner')}<p>${message}</p>
    <div class="actions">
      <button class="btn primary" data-action="scan">${t('scanWifi')}</button>
      <button class="btn" data-action="import">${t('importScan')}</button>
      <button class="btn" data-action="demo">${t('demoScan')}</button>
    </div></section>`;

export const actionBar = () => html`
  <div class="actions">
    <button class="btn primary" data-action="scan">${icon('scanner')}${t('scanWifi')}</button>
    <button class="btn" data-action="import">${icon('upload')}${t('importScan')}</button>
    <button class="btn" data-action="demo">${icon('play')}${t('demoScan')}</button>
    <button class="btn" data-action="refresh">${icon('refresh')}${t('refresh').toUpperCase()}</button>
  </div>`;

export const kvList = (rows) => html`<dl class="kv">${rows.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v instanceof Object ? v : show(v)}</dd></div>`)}</dl>`;

export const scanTime = (scan) => (scan ? formatDateTime(scan.timestamp, getLanguage()) : t('notYet'));
