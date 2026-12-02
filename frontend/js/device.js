// Informasi perangkat yang memang disediakan browser. Tanpa fingerprinting:
// tidak ada canvas/audio/font probing, ID perangkat hanyalah angka acak lokal.
import { kvGet, kvSet } from './storage.js';
import { uid, NA } from './utils.js';

export async function getDeviceId() {
  let id = await kvGet('deviceId');
  if (!id) { id = uid('dev'); await kvSet('deviceId', id); }
  return id;
}

function detectOs(ua) {
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS / iPadOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/CrOS/i.test(ua)) return 'ChromeOS';
  if (/Mac OS X/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return NA;
}

function detectBrowser(ua) {
  const found = [['Edge', /Edg\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/],
    ['Firefox', /Firefox\/(\d+)/], ['Chrome', /Chrome\/(\d+)/], ['Safari', /Version\/(\d+).*Safari/]]
    .map(([name, re]) => [name, ua.match(re)]).find(([, m]) => m);
  return found ? `${found[0]} ${found[1][1]}` : NA;
}

export function getDeviceInfo() {
  const ua = navigator.userAgent || '';
  const c = navigator.connection;
  const type = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? 'Tablet'
    : /Mobi|iPhone/i.test(ua) ? 'Smartphone' : 'Desktop';
  return {
    browser: detectBrowser(ua),
    os: detectOs(ua),
    deviceType: type,
    screen: `${screen.width} × ${screen.height} @ ${window.devicePixelRatio || 1}x`,
    userAgent: ua || NA,
    connectionType: c?.type || NA,
    effectiveType: c?.effectiveType || NA,
    downlink: c?.downlink !== undefined ? `${c.downlink} Mbps` : NA,
    rtt: c?.rtt !== undefined ? `${c.rtt} ms` : NA,
    online: navigator.onLine,
    language: navigator.language || NA,
  };
}
