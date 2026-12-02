import { html } from '../utils.js';
import { t } from '../i18n.js';
import { actionBar, demoBanner, toast, kvList, scanTime, bandBadge } from '../ui.js';
import { detectCapabilities } from '../scanner.js';
import { normalizeNetwork } from '../wifi-analyzer.js';
import { getChannelFrequency } from '../channel-engine.js';
import { storeScan } from '../actions.js';

const draft = [];

const validChannel = (band, channel) => (band === '2.4' ? channel >= 1 && channel <= 14
  : band === '5' ? channel >= 32 && channel <= 177 : channel >= 1 && channel <= 233)
  && getChannelFrequency(channel, band) !== null;

export function render(ctx) {
  const caps = detectCapabilities();
  const mode = (name, ok, note) => html`<li><div><strong>${t(name)}</strong>${note ? html`<p class="note">${note}</p>` : ''}</div>
    <span class="badge ${ok ? 'int-low' : ''}">${t(ok ? 'available' : 'unavailable')}</span></li>`;
  const connection = caps.connection;

  ctx.main.innerHTML = String(html`
    ${demoBanner(ctx.scan)}
    <section class="card scan-hero">
      <div class="radar ${caps.bridge ? 'live' : ''}" aria-hidden="true"></div>
      <div>
        <h2>${t('startScan')}</h2>
        <p>${caps.bridge ? t('statusReady') : t('noScanner')}</p>
        ${actionBar()}
        <p class="note">${t('lastScan')}: ${scanTime(ctx.scan)}</p>
      </div>
    </section>
    <div class="grid two">
      <section class="card"><h2>${t('modes')}</h2><ul class="mode-list">
        ${mode('modeA', caps.browserInfo, t('modeANote'))}
        ${mode('modeB', caps.bridge, 'scanner-android/')}
        ${mode('modeC', true)}
        ${mode('modeD', true)}
      </ul>
      ${connection ? kvList([[t('effectiveType'), connection.effectiveType], [t('downlink'), connection.downlink === undefined ? null : `${connection.downlink} Mbps`], [t('connectionType'), connection.type]]) : ''}
      </section>
      <section class="card"><h2>${t('commands')}</h2>
        <h3>Windows (PowerShell)</h3><pre><code>netsh wlan show networks mode=bssid | Out-File -Encoding utf8 scan.txt</code></pre>
        <h3>Linux</h3><pre><code>nmcli -t -f SSID,BSSID,SIGNAL,CHAN,FREQ,RATE,SECURITY dev wifi list > scan.txt</code></pre>
        <h3>CSV</h3><pre><code>ssid,bssid,rssi,channel,band,width,security</code></pre>
      </section>
    </div>
    <section class="card">
      <h2>${t('manualTitle')}</h2><p>${t('manualHelp')}</p>
      <form id="manualForm" class="form-grid">
        <label class="field">${t('ssid')}<input name="ssid" maxlength="64"></label>
        <label class="field">${t('bssid')}<input name="bssid" maxlength="17" pattern="([0-9A-Fa-f]{2}[:\\-]){5}[0-9A-Fa-f]{2}" placeholder="AA:BB:CC:DD:EE:FF"></label>
        <label class="field">${t('band')}<select name="band"><option value="2.4">2.4 GHz</option><option value="5">5 GHz</option><option value="6">6 GHz</option></select></label>
        <label class="field">${t('channel')}<input name="channel" type="number" min="1" max="233" required></label>
        <label class="field">${t('rssi')} (dBm)<input name="rssi" type="number" min="-120" max="0"></label>
        <label class="field">${t('width')}<select name="channelWidth"><option value="">N/A</option><option>20</option><option>40</option><option>80</option><option>160</option><option>320</option></select></label>
        <label class="field">${t('security')}<input name="security" maxlength="60"></label>
        <button class="btn" type="submit">${t('addRow')}</button>
      </form>
      ${draft.length ? html`<ul class="draft">${draft.map((n, i) => html`<li>${bandBadge(n.band)}<span>${n.ssid || t('hidden')} · CH ${n.channel} · ${n.rssi ?? 'N/A'} dBm</span><button type="button" class="btn small" data-remove="${i}">${t('delete')}</button></li>`)}</ul>
        <button type="button" class="btn primary" id="saveDraft">${t('saveScan')}</button>` : ''}
    </section>`);

  ctx.main.querySelector('#manualForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    if (!validChannel(data.band, Number(data.channel))) { toast(t('manualInvalid'), 'error'); return; }
    draft.push(normalizeNetwork(data, 'manual'));
    render(ctx);
  });
  ctx.main.querySelectorAll('[data-remove]').forEach((b) =>
    b.addEventListener('click', () => { draft.splice(Number(b.dataset.remove), 1); render(ctx); }));
  ctx.main.querySelector('#saveDraft')?.addEventListener('click', async () => {
    const networks = draft.splice(0);
    await storeScan(ctx, { networks, source: 'manual' });
    location.href = 'networks.html';
  });
}
