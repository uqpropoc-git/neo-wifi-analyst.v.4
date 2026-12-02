// Sumber data scan. Browser biasa TIDAK dapat memindai WiFi di sekitar;
// pemindaian nyata hanya lewat bridge native (window.NeoScannerBridge).
import { normalizeNetwork } from './wifi-analyzer.js';
import { uid } from './utils.js';

const SCAN_TIMEOUT_MS = 20000;

export function detectCapabilities(win = window) {
  const bridge = Boolean(win.NeoScannerBridge && typeof win.NeoScannerBridge.startScan === 'function');
  const connection = win.navigator?.connection || null;
  return { bridge, browserInfo: Boolean(connection), connection };
}

/** Meminta scan ke aplikasi native; hasil datang lewat event "neo-scan-result". */
export function scanWithBridge(win = window) {
  if (!detectCapabilities(win).bridge) return Promise.reject(new Error('SCANNER_UNAVAILABLE'));
  const requestId = uid('req');
  return new Promise((resolve, reject) => {
    const done = (fn, value) => {
      clearTimeout(timer);
      win.removeEventListener('neo-scan-result', onResult);
      fn(value);
    };
    const onResult = (event) => {
      const data = event.detail || {};
      if (data.requestId !== requestId) return;
      if (!data.ok) { done(reject, new Error(data.error || 'SCAN_FAILED')); return; }
      const timestamp = new Date().toISOString();
      done(resolve, {
        networks: (data.networks || []).map((n) => normalizeNetwork(n, 'android', timestamp)),
        device: data.device || null,
        cached: data.fresh === false,
      });
    };
    const timer = setTimeout(() => done(reject, new Error('SCAN_TIMEOUT')), SCAN_TIMEOUT_MS);
    win.addEventListener('neo-scan-result', onResult);
    try { win.NeoScannerBridge.startScan(requestId); } catch { done(reject, new Error('SCAN_FAILED')); }
  });
}

// [ssid, bssid, rssi, channel, band, width, security, standard, maxRate]
const DEMO = [
  ['Office-WiFi', '02:00:5E:10:00:01', -42, 1, '2.4', 20, 'WPA2-Personal', '802.11n', 144],
  ['Office-WiFi', '02:00:5E:10:00:02', -48, 36, '5', 80, 'WPA3-Personal', '802.11ax', 1201],
  ['Guest-WiFi', '02:00:5E:10:00:03', -57, 6, '2.4', 20, 'WPA2-Personal', '802.11n', 144],
  ['DIRECT-Printer', '02:00:5E:10:00:04', -66, 6, '2.4', 20, 'WPA2-Personal', '802.11n', 72],
  ['MeetingRoom', '02:00:5E:10:00:05', -55, 44, '5', 40, 'WPA2-Enterprise', '802.11ac', 400],
  ['AP-Lobby', '02:00:5E:10:00:06', -63, 11, '2.4', 40, 'WPA2-Personal', '802.11n', 300],
  ['Warehouse-AP', '02:00:5E:10:00:07', -78, 3, '2.4', 20, 'WPA2-Personal', '802.11n', 72],
  ['Finance-Secure', '02:00:5E:10:00:08', -61, 149, '5', 80, 'WPA3-Enterprise', '802.11ax', 1201],
  ['IoT-Sensors', '02:00:5E:10:00:09', -72, 1, '2.4', 20, 'WPA2-Personal', '802.11n', 72],
  ['CCTV-Link', '02:00:5E:10:00:0A', -68, 157, '5', 40, 'WPA2-Personal', '802.11ac', 400],
  ['', '02:00:5E:10:00:0B', -83, 8, '2.4', 20, 'Open', '802.11g', 54],
  ['Lab-6E', '02:00:5E:10:00:0C', -52, 5, '6', 160, 'WPA3-Personal', '802.11ax', 2402],
  ['Neighbor-Home', '02:00:5E:10:00:0D', -76, 6, '2.4', 20, 'WPA2-Personal', '802.11n', 144],
  ['Cafe-FreeWiFi', '02:00:5E:10:00:0E', -86, 52, '5', 20, 'Open', '802.11ac', 86],
];

export function demoScan(random = Math.random) {
  const timestamp = new Date().toISOString();
  return DEMO.map(([ssid, bssid, rssi, channel, band, channelWidth, security, standard, maxRate]) =>
    normalizeNetwork({ ssid, bssid, rssi: rssi + Math.round(random() * 4 - 2), channel, band, channelWidth,
      security, standard, maxRate, vendor: 'Demo Vendor' }, 'demo', timestamp));
}
