import { html, toNum } from '../utils.js';
import { t, setLanguage } from '../i18n.js';
import { toast, errorMessage } from '../ui.js';
import { saveSettings, apiConfig } from '../settings.js';
import { DOMAINS, BANDS } from '../channel-engine.js';
import { ping, call } from '../api.js';

const LEVELS = ['excellent', 'good', 'fair', 'weak'];

function readForm(form, current) {
  const data = new FormData(form);
  const value = (name) => String(data.get(name) ?? '').trim();
  const thresholds = Object.fromEntries(LEVELS.map((l) => [l, toNum(value(`th_${l}`)) ?? current.thresholds[l]]));
  if (!(thresholds.excellent > thresholds.good && thresholds.good > thresholds.fair && thresholds.fair > thresholds.weak)) throw new Error('thresholdOrder');
  const custom = Object.fromEntries(BANDS.map((b) => [b, [...new Set(value(`custom_${b}`).split(',').map(Number)
    .filter((n) => Number.isInteger(n) && n > 0 && n <= 233))].sort((x, y) => x - y)]));
  return {
    ...current,
    apiUrl: value('apiUrl'), apiToken: value('apiToken'), adminToken: value('adminToken'), userName: value('userName').slice(0, 60),
    scannerMode: value('scannerMode'), domain: value('domain'), custom, thresholds, width: Number(value('width')),
    theme: value('theme'), language: value('language'), autoRefresh: data.has('autoRefresh'), demoMode: data.has('demoMode'),
    scanInterval: Math.max(30, toNum(value('scanInterval')) ?? 60),
  };
}

export function render(ctx) {
  const s = ctx.settings;
  const select = (name, label, options) => html`<label class="field">${label}<select name="${name}">${options.map(([v, l]) => html`<option value="${v}" ${String(s[name]) === String(v) ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const input = (name, label, value, type = 'text') => html`<label class="field">${label}<input name="${name}" type="${type}" value="${value}" autocomplete="off" spellcheck="false"></label>`;
  const check = (name, label) => html`<label class="check"><input type="checkbox" name="${name}" ${s[name] ? 'checked' : ''}> ${label}</label>`;

  ctx.main.innerHTML = String(html`<form id="settingsForm" novalidate>
    <section class="card"><h2>${t('server')}</h2><div class="form-grid wide">
      ${input('apiUrl', t('apiUrl'), s.apiUrl || apiConfig(s).url, 'url')}
      ${input('apiToken', t('apiToken'), s.apiToken, 'password')}
      ${input('adminToken', t('adminToken'), s.adminToken, 'password')}
      ${input('userName', t('userName'), s.userName)}
    </div><p class="note">${t('tokenNote')}</p>
    <div class="actions"><button type="button" class="btn" data-run="ping">${t('testConnection')}</button>
      <button type="button" class="btn" data-run="push">${t('pushSettings')}</button><button type="button" class="btn" data-run="pull">${t('pullSettings')}</button></div></section>
    <section class="card"><h2>${t('analysis')}</h2><div class="form-grid">
      ${select('scannerMode', t('scannerMode'), ['auto', 'bridge', 'import', 'demo'].map((m) => [m, t(`mode_${m}`)]))}
      ${select('domain', t('regDomain'), Object.entries(DOMAINS).map(([k, d]) => [k, d.name]))}
      ${select('width', t('targetWidth'), [20, 40, 80, 160].map((w) => [w, `${w} MHz`]))}
      ${input('scanInterval', t('scanInterval'), s.scanInterval, 'number')}
    </div>
    <fieldset><legend>${t('rssiThreshold')}</legend><div class="form-grid">${LEVELS.map((l) => input(`th_${l}`, `${t(`sig_${l}`)} ≥`, s.thresholds[l], 'number'))}</div></fieldset>
    <fieldset><legend>Custom</legend>${BANDS.map((b) => input(`custom_${b}`, t('customChannels', { band: b }), s.custom[b].join(', ')))}</fieldset>
    ${check('autoRefresh', t('autoRefresh'))}${check('demoMode', t('demoMode'))}</section>
    <section class="card"><h2>${t('appearance')}</h2><div class="form-grid">
      ${select('theme', t('theme'), ['light', 'dark', 'system'].map((v) => [v, t(v)]))}
      ${select('language', t('languageLabel'), [['id', 'Indonesia'], ['en', 'English']])}
    </div></section>
    <div class="actions"><button type="submit" class="btn primary">${t('save')}</button></div></form>`);

  const form = ctx.main.querySelector('#settingsForm');
  const collect = () => {
    try { return readForm(form, ctx.settings); } catch (error) { toast(t(error.message), 'error'); return null; }
  };
  const apply = async (next) => {
    const reload = next.language !== ctx.settings.language;
    ctx.settings = next;
    await saveSettings(next);
    setLanguage(next.language);
    if (reload) location.reload();
    else { await ctx.rerender(); toast(t('saved')); }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); const next = collect(); if (next) apply(next); });
  form.querySelectorAll('[data-run]').forEach((button) => button.addEventListener('click', async () => {
    const next = collect();
    if (!next) return;
    button.disabled = true;
    try {
      if (button.dataset.run === 'ping') {
        const result = await ping(next);
        toast(t('connected', { v: result.version }));
      } else if (button.dataset.run === 'push') {
        const { domain, width, thresholds, custom } = next;
        await call(next, 'saveSettings', { settings: { domain, width, thresholds, custom } }, { admin: true });
        toast(t('saved'));
      } else {
        const remote = await call(next, 'getSettings');
        const allowed = Object.fromEntries(['domain', 'width', 'thresholds', 'custom'].filter((k) => remote[k] !== undefined).map((k) => [k, remote[k]]));
        await apply({ ...next, ...allowed });
      }
    } catch (error) { toast(errorMessage(error), 'error'); }
    button.disabled = false;
  }));
}
