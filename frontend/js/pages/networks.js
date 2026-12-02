import { html, debounce, show } from '../utils.js';
import { t } from '../i18n.js';
import { demoBanner, emptyState, bandBadge, signalBadge, interferenceBadge, rssiText } from '../ui.js';
import { bubbleChart } from '../charts.js';
import { showNetworkDetails } from '../details.js';

const PAGE_SIZE = 25;
const state = { q: new URLSearchParams(location.search).get('q') || '', band: '', signal: '', channel: '', sort: 'rssi', asc: false, page: 1, tab: 'table' };

const COLUMNS = [['ssid', 'ssid'], ['bssid', 'bssid'], ['rssi', 'rssi'], ['channel', 'channel'], ['band', 'band'],
  ['channelWidth', 'width'], ['security', 'security'], ['standard', 'standard'], ['maxRate', 'maxRate'],
  ['signalQuality', 'signal'], ['interferenceIndex', 'status']];
const NUMERIC = ['rssi', 'channel', 'band', 'channelWidth', 'maxRate', 'signalQuality', 'interferenceIndex'];

function filtered(networks) {
  const q = state.q.trim().toLowerCase();
  const list = networks.filter((n) =>
    (!q || `${n.ssid} ${n.bssid || ''}`.toLowerCase().includes(q))
    && (!state.band || n.band === state.band)
    && (!state.signal || n.signalLevel === state.signal)
    && (!state.channel || String(n.channel) === state.channel));
  const key = state.sort;
  return list.sort((a, b) => {
    const [x, y] = [a[key], b[key]];
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    const diff = NUMERIC.includes(key) ? Number(x) - Number(y) : String(x).localeCompare(String(y));
    return state.asc ? diff : -diff;
  });
}

function renderRows(ctx) {
  const list = filtered(ctx.analysis.networks);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  state.page = Math.min(state.page, pages);
  const rows = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
  const cell = (label, content) => html`<td data-label="${t(label)}">${content}</td>`;
  const target = ctx.main.querySelector('#results');
  target.innerHTML = String(html`
    <p class="note" role="status">${t('showing', { n: list.length })}</p>
    ${list.length ? html`<table class="net-table"><thead><tr>${COLUMNS.map(([key, label]) => html`
      <th scope="col" aria-sort="${state.sort === key ? (state.asc ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${key}">${t(label)}</button></th>`)}</tr></thead>
      <tbody>${rows.map((n) => html`<tr data-id="${n.id}">
        ${cell('ssid', html`<button type="button" class="link">${n.ssid || t('hidden')}</button>`)}
        ${cell('bssid', show(n.bssid))}${cell('rssi', rssiText(n))}${cell('channel', show(n.channel))}${cell('band', bandBadge(n.band))}
        ${cell('width', show(n.channelWidth, ' MHz'))}${cell('security', show(n.security))}${cell('standard', show(n.standard))}
        ${cell('maxRate', show(n.maxRate, ' Mbps'))}${cell('signal', signalBadge(n.signalLevel))}${cell('status', interferenceBadge(n.interferenceLevel))}
      </tr>`)}</tbody></table>` : html`<p>${t('noNetworks')}</p>`}
    ${pages > 1 ? html`<div class="actions pager"><button class="btn" type="button" data-pager="-1">${t('prev')}</button><span>${t('page', { p: state.page, n: pages })}</span><button class="btn" type="button" data-pager="1">${t('next')}</button></div>` : ''}
    ${ctx.analysis.estimated.rssi ? html`<p class="note">* ${t('noteEstimated')}</p>` : ''}`);
}

export function render(ctx) {
  const { main, analysis, scan } = ctx;
  if (!scan) { main.innerHTML = String(emptyState()); return; }
  const channels = [...new Set(analysis.networks.map((n) => n.channel))].filter((c) => c !== null).sort((a, b) => a - b);
  const option = (value, label, current) => html`<option value="${value}" ${String(value) === String(current) ? 'selected' : ''}>${label}</option>`;
  main.innerHTML = String(html`
    ${demoBanner(scan)}
    <div class="tabs" role="group">
      <button type="button" data-tab="table" aria-pressed="${String(state.tab === 'table')}">${t('nav_networks')}</button>
      <button type="button" data-tab="graph" aria-pressed="${String(state.tab === 'graph')}">${t('networkGraph').split(' (')[0]}</button>
    </div>
    ${state.tab === 'graph' ? html`<section class="card"><h2>${t('networkGraph')}</h2>${bubbleChart(analysis.networks, { label: t('networkGraph'), hidden: t('hidden') })}</section>` : html`
    <section class="card">
      <div class="filters">
        <label class="field grow">${t('searchPlaceholder')}<input type="search" id="q" value="${state.q}"></label>
        <label class="field">${t('filterBand')}<select data-filter="band">${['', '2.4', '5', '6'].map((b) => option(b, b ? `${b} GHz` : t('all'), state.band))}</select></label>
        <label class="field">${t('filterSignal')}<select data-filter="signal">${['', 'excellent', 'good', 'fair', 'weak', 'veryweak'].map((s) => option(s, s ? t(`sig_${s}`) : t('all'), state.signal))}</select></label>
        <label class="field">${t('filterChannel')}<select data-filter="channel">${['', ...channels].map((c) => option(c, c === '' ? t('all') : c, state.channel))}</select></label>
        <label class="field">${t('sortBy')}<select data-filter="sort">${COLUMNS.map(([key, label]) => option(key, t(label), state.sort))}</select></label>
      </div>
      <div id="results"></div>
    </section>`}`);

  main.onclick = (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { state.tab = tab.dataset.tab; render(ctx); return; }
    const sort = e.target.closest('[data-sort]');
    if (sort) {
      state.asc = state.sort === sort.dataset.sort ? !state.asc : false;
      state.sort = sort.dataset.sort;
      main.querySelector('[data-filter=sort]').value = state.sort;
      renderRows(ctx);
      return;
    }
    // Jangan memakai data-page: atribut itu sudah dipakai <body> sebagai nama halaman.
    const pager = e.target.closest('[data-pager]');
    if (pager) { state.page = Math.max(1, state.page + Number(pager.dataset.pager)); renderRows(ctx); return; }
    const row = e.target.closest('tr[data-id]');
    if (row) showNetworkDetails(ctx.analysis.networks.find((n) => n.id === row.dataset.id), ctx.scan);
  };
  if (state.tab !== 'table') return;
  main.querySelector('#q').addEventListener('input', debounce((e) => { state.q = e.target.value; state.page = 1; renderRows(ctx); }));
  main.querySelectorAll('[data-filter]').forEach((el) => el.addEventListener('change', () => {
    state[el.dataset.filter] = el.value; state.page = 1; renderRows(ctx);
  }));
  renderRows(ctx);
}
