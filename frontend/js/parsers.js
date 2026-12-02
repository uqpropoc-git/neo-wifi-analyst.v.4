// Membaca hasil scan dari file/teks: JSON, CSV, Windows netsh, Linux nmcli.
import { normalizeNetwork } from './wifi-analyzer.js';
import { toNum } from './utils.js';

export const MAX_NETWORKS = 500;

/** Persen kualitas (Windows/nmcli) ke dBm. Ini perkiraan, ditandai di UI. */
export const percentToDbm = (percent) => Math.round(percent / 2 - 100);

export function parseNetsh(content) {
  const rows = [];
  let ssid = '';
  let auth = null;
  let cipher = null;
  let current = null;
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*(.*?)\s*:\s?(.*)$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    const value = rawValue.trim();
    let m;
    if ((m = key.match(/^SSID\s+\d+$/i))) { ssid = value; auth = cipher = null; current = null; }
    else if (/^(Authentication|Autentikasi)$/i.test(key)) auth = value;
    else if (/^(Encryption|Enkripsi)$/i.test(key)) cipher = value;
    else if (/^BSSID\s+\d+$/i.test(key)) {
      current = { ssid, bssid: value, security: [auth, cipher].filter(Boolean).join(' / ') };
      rows.push(current);
    } else if (!current) continue;
    else if (/^(Signal|Sinyal)$/i.test(key)) {
      const percent = toNum(value.replace('%', ''));
      if (percent !== null) { current.rssi = percentToDbm(percent); current.rssiEstimated = true; }
    } else if (/^(Radio type|Jenis radio|Tipe radio)$/i.test(key)) current.standard = value;
    else if (/^Band$/i.test(key)) current.band = value;
    else if (/^(Channel|Saluran|Kanal)$/i.test(key)) current.channel = toNum(value);
    else if (/\(Mbps\)$/i.test(key)) {
      const rates = value.split(/\s+/).map(Number).filter(Number.isFinite);
      if (rates.length) current.maxRate = Math.max(current.maxRate || 0, ...rates);
    }
  }
  return rows;
}

/** Format: nmcli -t -f SSID,BSSID,SIGNAL,CHAN,FREQ,RATE,SECURITY dev wifi list */
export function parseNmcli(content) {
  return content.split(/\r?\n/).filter(Boolean).map((line) => {
    const parts = line.split(/(?<!\\):/).map((p) => p.replace(/\\([:\\])/g, '$1'));
    if (parts.length < 7) return null;
    const [ssid, bssid, signal, chan, freq, rate, ...security] = parts;
    const percent = toNum(signal);
    return {
      ssid, bssid, channel: toNum(chan), frequency: toNum(freq.replace(/[^\d]/g, '')),
      rssi: percent === null ? null : percentToDbm(percent), rssiEstimated: percent !== null,
      maxRate: toNum(rate.replace(/[^\d.]/g, '')), security: security.join(':') || 'Open',
    };
  }).filter(Boolean);
}

function splitCsvLine(line, separator) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cell += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) { cells.push(cell); cell = ''; }
    else cell += c;
  }
  cells.push(cell);
  return cells;
}

const CSV_ALIASES = {
  ssid: 'ssid', bssid: 'bssid', mac: 'bssid', rssi: 'rssi', signal: 'rssi', channel: 'channel',
  frequency: 'frequency', freq: 'frequency', band: 'band', width: 'channelWidth',
  channelwidth: 'channelWidth', security: 'security', standard: 'standard', maxrate: 'maxRate',
  vendor: 'vendor', noise: 'noise',
};

export function parseCsv(content) {
  const lines = content.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const separator = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const headers = splitCsvLine(lines[0], separator).map((h) => CSV_ALIASES[h.trim().toLowerCase().replace(/[\s_]/g, '')]);
  if (!headers.includes('ssid') && !headers.includes('bssid')) return [];
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line, separator);
    return Object.fromEntries(headers.map((h, i) => [h, cells[i]?.trim()]).filter(([h]) => h));
  });
}

/**
 * @returns {{format:string, networks:object[], demo:boolean, skipped:number}}
 * Melempar Error('IMPORT_EMPTY') atau Error('IMPORT_FORMAT').
 */
export function parseScan(content) {
  const textContent = String(content || '').replace(/^﻿/, '').trim();
  if (!textContent) throw new Error('IMPORT_EMPTY');
  let rows = [];
  let format;
  let demo = false;
  if (textContent.startsWith('{') || textContent.startsWith('[')) {
    let data;
    try { data = JSON.parse(textContent); } catch { throw new Error('IMPORT_FORMAT'); }
    rows = Array.isArray(data) ? data : data.networks;
    demo = Boolean(data.demo || data.isDemo || (Array.isArray(rows) && rows.some((r) => r?.source === 'demo')));
    format = 'json';
  } else if (/^\s*BSSID\s+\d+\s*:/im.test(textContent)) {
    rows = parseNetsh(textContent);
    format = 'netsh';
  } else if (/(?:[0-9A-F]{2}\\:){5}[0-9A-F]{2}/i.test(textContent)) {
    rows = parseNmcli(textContent);
    format = 'nmcli';
  } else {
    rows = parseCsv(textContent);
    format = 'csv';
  }
  if (!Array.isArray(rows)) throw new Error('IMPORT_FORMAT');
  const timestamp = new Date().toISOString();
  const normalized = rows.slice(0, MAX_NETWORKS)
    .filter((r) => r && typeof r === 'object')
    .map((r) => normalizeNetwork({ ...r, id: undefined }, demo ? 'demo' : 'import', timestamp));
  // Baris tanpa channel maupun frekuensi tidak bisa dianalisis.
  const networks = normalized.filter((n) => n.channel !== null && n.band);
  if (!networks.length) throw new Error('IMPORT_FORMAT');
  return { format, networks, demo, skipped: rows.length - networks.length };
}
