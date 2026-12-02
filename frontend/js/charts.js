// Grafik SVG buatan sendiri: ringan, bisa offline, dan mengikuti tema.
import { html, raw, escapeHtml, isNum } from './utils.js';
import { getSpan, getAllowedChannels, getChannelFrequency } from './channel-engine.js';

const PALETTE = ['#0891b2', '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#ca8a04', '#0d9488', '#dc2626', '#4f46e5'];

export const colorFor = (key) => {
  let hash = 0;
  for (const c of String(key)) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
};

const clip = (s, n = 16) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const name = (n, hidden) => n.ssid || hidden;

const svg = (width, height, label, body) => raw(
  `<div class="chart-scroll"><svg class="chart" viewBox="0 0 ${width} ${height}" style="min-width:${Math.round(width * 0.8)}px" role="img" aria-label="${escapeHtml(label)}">${body}</svg></div>`);

const txt = (x, y, value, anchor = 'middle', cls = 'tick', fill = '') =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" class="${cls}"${fill ? ` style="fill:${fill}"` : ''}>${escapeHtml(value)}</text>`;
const line = (x1, y1, x2, y2, cls = 'gridline') =>
  `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${cls}"/>`;

function rssiAxis(left, right, top, bottom) {
  const y = (rssi) => bottom - ((Math.max(-100, Math.min(-20, rssi)) + 100) / 80) * (bottom - top);
  let body = '';
  for (let v = -100; v <= -20; v += 20) body += line(left, y(v), right, y(v)) + txt(left - 8, y(v) + 4, v, 'end');
  body += txt(left - 8, top - 10, 'dBm', 'end');
  return { y, body };
}

/** Sumbu frekuensi bersegmen: celah kosong yang lebar dipadatkan. */
function frequencyScale(intervals, left, right) {
  const segments = [];
  [...intervals].sort((a, b) => a[0] - b[0]).forEach(([lo, hi]) => {
    const last = segments[segments.length - 1];
    if (last && lo <= last[1] + 40) last[1] = Math.max(last[1], hi);
    else segments.push([lo, hi]);
  });
  const gap = 24;
  const span = segments.reduce((a, [lo, hi]) => a + hi - lo, 0);
  const unit = (right - left - gap * (segments.length - 1)) / span;
  const x = (f) => {
    let offset = left;
    for (const [lo, hi] of segments) {
      if (f <= hi) return offset + Math.max(0, f - lo) * unit;
      offset += (hi - lo) * unit + gap;
    }
    return right;
  };
  return { x, segments };
}

/** Peta channel: setiap AP berupa kurva selebar channel dan setinggi RSSI. */
export function spectrumChart(networks, band, { domain, custom, label, hidden }) {
  const allowed = getAllowedChannels(band, domain, custom);
  const list = networks.filter((n) => n.band === band && getSpan(n));
  const intervals = allowed.map((c) => [getChannelFrequency(c, band) - 12, getChannelFrequency(c, band) + 12])
    .concat(list.map((n) => [getSpan(n).low, getSpan(n).high]));
  if (!intervals.length) return raw('');
  const width = band === '2.4' ? 760 : Math.max(760, allowed.length * 34);
  const height = 300;
  const [left, right, top, bottom] = [48, width - 14, 28, 262];
  const { x } = frequencyScale(intervals, left, right);
  const axis = rssiAxis(left, right, top, bottom);
  let body = axis.body;
  const step = allowed.length > 30 ? 2 : 1;
  allowed.forEach((c, i) => {
    if (i % step) return;
    const px = x(getChannelFrequency(c, band));
    body += line(px, bottom, px, bottom + 4, 'axis') + txt(px, bottom + 17, c);
  });
  [...list].sort((a, b) => (b.rssi ?? -100) - (a.rssi ?? -100)).forEach((n) => {
    const s = getSpan(n);
    const [x0, x1] = [x(s.low), x(s.high)];
    const peak = axis.y(n.rssi ?? -90);
    const slope = (x1 - x0) * 0.14;
    const color = colorFor(n.bssid || n.ssid);
    const title = `${name(n, hidden)} · CH ${n.channel} · ${n.channelWidth || '?'} MHz · ${n.rssi ?? 'N/A'} dBm`;
    body += `<g class="curve"><title>${escapeHtml(title)}</title><path d="M${x0} ${bottom} C${x0 + slope} ${bottom} ${x0 + slope / 2} ${peak} ${x0 + slope * 1.6} ${peak} L${x1 - slope * 1.6} ${peak} C${x1 - slope / 2} ${peak} ${x1 - slope} ${bottom} ${x1} ${bottom} Z" fill="${color}" fill-opacity="0.14" stroke="${color}" stroke-width="2"/>`;
    body += `${txt((x0 + x1) / 2, peak - 5, clip(name(n, hidden)), 'middle', 'series', color)}</g>`;
  });
  body += line(left, bottom, right, bottom, 'axis');
  return svg(width, height, label, body);
}

/** Gelembung RSSI vs channel. Radius mengikuti kekuatan sinyal. */
export function bubbleChart(networks, { label, hidden }) {
  const list = networks.filter((n) => isNum(n.channel) && n.band);
  const keys = [...new Set(list.map((n) => `${n.band}|${n.channel}`))].sort((a, b) => {
    const [ba, ca] = a.split('|').map(Number);
    const [bb, cb] = b.split('|').map(Number);
    return ba - bb || ca - cb;
  });
  const width = Math.max(760, keys.length * 56 + 70);
  const [left, right, top, bottom] = [48, width - 14, 28, 270];
  const axis = rssiAxis(left, right, top, bottom);
  const slot = (right - left) / Math.max(1, keys.length);
  let body = axis.body;
  keys.forEach((key, i) => {
    const [band, channel] = key.split('|');
    const px = left + slot * (i + 0.5);
    body += txt(px, bottom + 16, channel) + txt(px, bottom + 30, `${band}G`, 'middle', 'tick muted');
  });
  list.forEach((n) => {
    const px = left + slot * (keys.indexOf(`${n.band}|${n.channel}`) + 0.5);
    const r = 5 + Math.max(0, (n.rssi ?? -90) + 90) / 4;
    const color = colorFor(n.bssid || n.ssid);
    body += `<circle cx="${px}" cy="${axis.y(n.rssi ?? -90)}" r="${r.toFixed(1)}" fill="${color}" fill-opacity="0.45" stroke="${color}"><title>${escapeHtml(`${name(n, hidden)} · CH ${n.channel} · ${n.rssi ?? 'N/A'} dBm`)}</title></circle>`;
  });
  return svg(width, 308, label, body);
}

/** Batang skor kepadatan per channel (0 = sepi, 100 = sangat padat). */
export function congestionChart(scores, best, { label }) {
  const width = Math.max(560, scores.length * 38 + 60);
  const [left, right, top, bottom] = [48, width - 10, 20, 180];
  const slot = (right - left) / Math.max(1, scores.length);
  let body = '';
  for (let v = 0; v <= 100; v += 25) {
    const y = bottom - (v / 100) * (bottom - top);
    body += line(left, y, right, y) + txt(left - 8, y + 4, `${v}%`, 'end');
  }
  scores.forEach((s, i) => {
    const load = 100 - s.score;
    const h = Math.max(2, (load / 100) * (bottom - top));
    const px = left + slot * i + slot * 0.18;
    body += `<rect x="${px}" y="${bottom - h}" width="${slot * 0.64}" height="${h}" rx="3" class="load-${s.category}"><title>${escapeHtml(`CH ${s.channel}: ${load}% · ${s.aps} AP`)}</title></rect>`;
    body += txt(left + slot * (i + 0.5), bottom + 16, s.channel, 'middle', s.channel === best ? 'tick strong' : 'tick');
  });
  return svg(width, 204, label, body);
}

export function signalBars(networks, { hidden, limit = 10 }) {
  const list = networks.filter((n) => isNum(n.rssi)).sort((a, b) => b.rssi - a.rssi).slice(0, limit);
  return html`<ul class="signal-list">${list.map((n) => html`
    <li><span class="signal-name">${name(n, hidden)}</span>
      <span class="meter" aria-hidden="true"><span class="meter-fill lvl-${n.signalLevel}" style="width:${n.signalQuality}%"></span></span>
      <span class="num">${n.rssi} dBm</span></li>`)}</ul>`;
}

/** Garis tren sederhana. points: [{label, value}] */
export function lineChart(points, { min, max, label, unit = '' }) {
  const width = Math.max(520, points.length * 40 + 60);
  const [left, right, top, bottom] = [48, width - 16, 16, 150];
  const lo = min ?? Math.min(...points.map((p) => p.value));
  const hi = max ?? Math.max(lo + 1, ...points.map((p) => p.value));
  const y = (v) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top);
  const x = (i) => (points.length === 1 ? (left + right) / 2 : left + (i / (points.length - 1)) * (right - left));
  let body = '';
  [lo, Math.round((lo + hi) / 2), hi].forEach((v) => { body += line(left, y(v), right, y(v)) + txt(left - 8, y(v) + 4, `${v}${unit}`, 'end'); });
  body += `<polyline class="trend" points="${points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}"/>`;
  const every = Math.ceil(points.length / 8);
  points.forEach((p, i) => {
    body += `<circle class="dot" cx="${x(i)}" cy="${y(p.value)}" r="3.5"><title>${escapeHtml(`${p.label}: ${p.value}${unit}`)}</title></circle>`;
    if (i % every === 0) body += txt(x(i), bottom + 18, p.label);
  });
  return svg(width, 176, label, body);
}
