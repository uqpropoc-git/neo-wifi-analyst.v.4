import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getBand, getChannelFrequency, getChannelFromFrequency, getSpan, calculateChannelOverlap, getCandidates, getAllowedChannels } from '../frontend/js/channel-engine.js';
import { analyzeNetworks, calculateRSSIQuality, normalizeNetwork } from '../frontend/js/wifi-analyzer.js';
import { getBestChannel, getAlternativeChannels } from '../frontend/js/recommendation-engine.js';
import { parseScan } from '../frontend/js/parsers.js';
import { demoScan } from '../frontend/js/scanner.js';
import { PdfDocument, latin1 } from '../frontend/js/pdf.js';
import { buildPdf, createReportRecord } from '../frontend/js/report.js';
import { html } from '../frontend/js/utils.js';
import { t, setLanguage, KEYS } from '../frontend/js/i18n.js';

const net = (channel, band, rssi, channelWidth = 20) => normalizeNetwork({ ssid: 'x', channel, band, rssi, channelWidth }, 'import');
const sample = (name) => readFileSync(new URL(`../samples/${name}`, import.meta.url), 'utf8');

test('band dan frekuensi', () => {
  assert.equal(getBand(2437), '2.4');
  assert.equal(getBand(5825), '5');
  assert.equal(getBand(5955), '6');
  assert.equal(getBand(null, 6), '2.4');
  assert.equal(getBand(null, 5, '6 GHz'), '6');
  assert.equal(getBand(null, null), null);
  assert.equal(getChannelFrequency(14, '2.4'), 2484);
  assert.equal(getChannelFrequency(36, '5'), 5180);
  assert.equal(getChannelFrequency(5, '6'), 5975);
  assert.equal(getChannelFromFrequency(5975), 5);
});

test('domain Indonesia membatasi channel', () => {
  assert.equal(getAllowedChannels('2.4', 'ID').length, 13);
  assert.ok(!getAllowedChannels('5', 'ID').includes(100));
  assert.ok(!getAllowedChannels('5', 'ID').includes(165));
  assert.equal(getAllowedChannels('6', 'ID').at(-1), 93);
  assert.equal(getAllowedChannels('2.4', 'US').at(-1), 11);
  assert.deepEqual(getAllowedChannels('5', 'CUSTOM', { 5: [36] }), [36]);
  assert.deepEqual([...new Set(getCandidates('5', 80, 'ID').map((c) => c.block))], [36, 52, 149]);
});

test('overlap: 1/6/11 terpisah, 40 MHz lebih lebar', () => {
  const span = (c, w) => getSpan({ channel: c, band: '2.4', channelWidth: w });
  assert.equal(calculateChannelOverlap(span(1), span(6)), 0);
  assert.equal(calculateChannelOverlap(span(6), span(11)), 0);
  assert.ok(calculateChannelOverlap(span(1), span(3)) > 0);
  assert.equal(calculateChannelOverlap(span(11), span(1, 40)), 0);
  assert.ok(calculateChannelOverlap(span(6), span(1, 40)) > 0);
  assert.equal(getSpan({ channel: 44, band: '5', channelWidth: 80 }).center, 5210);
});

test('klasifikasi RSSI dapat dikonfigurasi', () => {
  const level = (v, th) => calculateRSSIQuality(v, th).level;
  assert.deepEqual([-50, -51, -61, -71, -81].map((v) => level(v)), ['excellent', 'good', 'fair', 'weak', 'veryweak']);
  assert.equal(level(-55, { excellent: -55, good: -65, fair: -75, weak: -85 }), 'excellent');
  assert.equal(level(null), null);
});

test('rekomendasi mengikuti data scan', () => {
  const crowded = [net(1, '2.4', -45), net(1, '2.4', -50), net(6, '2.4', -80), net(11, '2.4', -40)];
  const best = getBestChannel(crowded, '2.4', { domain: 'ID' });
  assert.equal(best.channel, 6);
  const alternatives = getAlternativeChannels(crowded, '2.4', { domain: 'ID' });
  assert.equal(alternatives.length, 2);
  assert.ok(best.score >= alternatives[0].score && alternatives[0].score >= alternatives[1].score);
  assert.ok(best.reasons.length >= 3);
  assert.equal(getBestChannel([], '5', { domain: 'ID' }).score, 100);
});

test('analisis: hitungan, interferensi, health score', () => {
  const quiet = analyzeNetworks([net(1, '2.4', -40), net(36, '5', -50)]);
  const busy = analyzeNetworks(Array.from({ length: 12 }, () => net(6, '2.4', -45)));
  assert.equal(quiet.band24, 1);
  assert.equal(quiet.averageRssi, -45);
  assert.equal(quiet.interference.high, 0);
  assert.equal(busy.interference.high, 12);
  assert.ok(quiet.health.score > busy.health.score);
  assert.equal(analyzeNetworks([]).health, null);
});

test('data tidak tersedia tetap null', () => {
  const n = normalizeNetwork({ ssid: 'a', channel: 6 }, 'import');
  for (const key of ['rssi', 'security', 'vendor', 'noise', 'maxRate', 'channelWidth', 'signalQuality']) assert.equal(n[key], null, key);
});

test('impor netsh, nmcli, CSV, JSON', () => {
  const windows = parseScan(sample('contoh-netsh.txt'));
  assert.equal(windows.format, 'netsh');
  assert.equal(windows.networks.length, 3);
  assert.deepEqual([windows.networks[0].rssi, windows.networks[0].rssiEstimated, windows.networks[0].maxRate], [-56, true, 54]);
  assert.equal(windows.networks[1].band, '5');
  const linux = parseScan(sample('contoh-nmcli.txt'));
  assert.equal(linux.format, 'nmcli');
  assert.equal(linux.networks[1].bssid, '02:00:5E:AA:00:02');
  assert.equal(linux.networks[1].frequency, 5220);
  const csv = parseScan(sample('contoh-survei.csv'));
  assert.equal(csv.networks.length, 3);
  assert.equal(csv.networks[1].channelWidth, 80);
  assert.equal(parseScan(JSON.stringify({ demo: true, networks: [{ channel: 1 }] })).demo, true);
  assert.throws(() => parseScan(''), /IMPORT_EMPTY/);
  assert.throws(() => parseScan('halo dunia'), /IMPORT_FORMAT/);
  assert.throws(() => parseScan('{rusak'), /IMPORT_FORMAT/);
});

test('demo minimal 10 jaringan dan berlabel demo', () => {
  const networks = demoScan();
  assert.ok(networks.length >= 10);
  assert.ok(networks.every((n) => n.source === 'demo'));
});

test('SSID berbahaya di-escape', () => {
  assert.equal(String(html`<b>${'<img src=x onerror=alert(1)>'}</b>`), '<b>&lt;img src=x onerror=alert(1)&gt;</b>');
});

test('terjemahan lengkap untuk dua bahasa', () => {
  for (const lang of ['id', 'en']) {
    globalThis.document ||= { documentElement: {} };
    setLanguage(lang);
    for (const key of KEYS) assert.ok(t(key).length > 0, `${lang}:${key}`);
  }
  setLanguage('id');
});

test('PDF: struktur valid, xref tepat, banyak halaman', () => {
  const scan = { id: 'scan_test', timestamp: new Date().toISOString(), source: 'demo', demo: true, domain: 'ID', device: {} };
  const analysis = analyzeNetworks([...demoScan(), ...demoScan(), ...demoScan(), ...demoScan()]);
  const doc = buildPdf(scan, analysis, { language: 'id' });
  const data = doc.build();
  assert.ok(data.startsWith('%PDF-1.4'));
  assert.ok(data.endsWith('%%EOF'));
  assert.ok(doc.pages.length > 1);
  assert.ok([...data].every((c) => c.charCodeAt(0) < 256));
  const xref = Number(data.match(/startxref\n(\d+)/)[1]);
  assert.equal(data.slice(xref, xref + 4), 'xref');
  const offsets = [...data.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  offsets.forEach((offset, i) => assert.ok(data.slice(offset).startsWith(`${i + 1} 0 obj`)));
  assert.equal(latin1('Kafe ☕ (1)'), 'Kafe ? (1)');
  assert.ok(createReportRecord(scan, analysis, 'id').summary.startsWith('DEMO DATA'));
  assert.ok(new PdfDocument().build().includes('/Count 1'));
});
