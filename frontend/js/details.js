// Modal detail jaringan beserta riwayat RSSI dari scan tersimpan.
import { html, formatDateTime, show } from './utils.js';
import { t, getLanguage } from './i18n.js';
import { openModal, kvList, bandBadge, signalBadge, interferenceBadge, rssiText } from './ui.js';
import { lineChart } from './charts.js';
import { listScans } from './storage.js';

const identity = (n) => n.bssid || `${n.ssid}|${n.band}`;

export async function showNetworkDetails(net, scan) {
  const lang = getLanguage();
  // Riwayat demo dan riwayat nyata tidak pernah dicampur.
  const history = (await listScans()).reverse()
    .filter((s) => Boolean(s.demo) === Boolean(scan.demo))
    .map((s) => ({ at: s.timestamp, net: (s.networks || []).find((n) => identity(n) === identity(net)) }))
    .filter((h) => h.net);
  const points = history.filter((h) => h.net.rssi !== null).slice(-20)
    .map((h) => ({ label: formatDateTime(h.at, lang).slice(-5), value: h.net.rssi }));
  openModal(t('wifiDetails'), html`
    ${scan.demo ? html`<div class="banner demo">${t('demoBanner')}</div>` : ''}
    <h3 class="detail-name">${net.ssid || t('hidden')}</h3>
    <p>${bandBadge(net.band)} ${signalBadge(net.signalLevel)} ${interferenceBadge(net.interferenceLevel)}</p>
    ${kvList([
      [t('ssid'), net.ssid || t('hidden')], [t('bssid'), net.bssid], [t('rssi'), rssiText(net)],
      [t('signalQuality'), net.signalQuality === null ? null : `${net.signalQuality}%`],
      [t('frequency'), show(net.frequency, ' MHz')], [t('channel'), net.channel], [t('band'), show(net.band, ' GHz')],
      [t('channelWidth'), show(net.channelWidth, ' MHz')], [t('security'), net.security], [t('standard80211'), net.standard],
      [t('maxRate'), show(net.maxRate, ' Mbps')], [t('vendor'), net.vendor], [t('noise'), show(net.noise, ' dBm')],
      [t('firstSeen'), formatDateTime(history[0]?.at || net.timestamp, lang)],
      [t('lastSeen'), formatDateTime(history[history.length - 1]?.at || net.timestamp, lang)],
      [t('source'), t(`source_${net.source}`)],
    ])}
    ${net.rssiEstimated ? html`<p class="note">* ${t('noteEstimated')}</p>` : ''}
    ${points.length > 1 ? html`<h3>${t('rssiHistory')}</h3>${lineChart(points, { label: t('rssiHistory') })}` : ''}`);
}
