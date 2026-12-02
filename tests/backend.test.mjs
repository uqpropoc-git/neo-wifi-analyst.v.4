import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackend } from './gas-mock.mjs';

const scan = (id, networks = [{ ssid: '=HYPERLINK("http://x")', bssid: '02:00:5E:00:00:01', rssi: -50, channel: 6, band: '2.4', channelWidth: 20 }]) =>
  ({ id, timestamp: new Date().toISOString(), deviceId: 'dev_abc', source: 'import', domain: 'ID', healthScore: 80, bestChannel24: 1, device: { os: 'Windows' }, networks });

test('ping lewat GET', () => {
  const api = createBackend();
  const result = api.get({ action: 'ping' });
  assert.equal(result.success, true);
  assert.equal(result.data.app, 'NEO WiFi Analyst');
});

test('setupDatabase membuat semua sheet dan aman diulang', () => {
  const api = createBackend();
  const token = api.token();
  api.context.setupDatabase();
  assert.equal(api.token(), token);
  assert.deepEqual([...api.sheets.keys()].sort(), ['AUDIT_LOG', 'CONFIG', 'DEVICE_INFO', 'NETWORKS', 'REPORTS', 'SCANS', 'SCAN_SESSIONS', 'SETTINGS', 'USERS']);
  assert.equal(api.sheets.get('CONFIG').getLastRow(), 3);
});

test('simpan, baca, hapus scan', () => {
  const api = createBackend();
  assert.equal(api.post('saveScan', scan('scan_1')).data.networkCount, 1);
  assert.equal(api.post('saveScan', scan('scan_1')).data.duplicate, true);
  assert.equal(api.post('saveScan', scan('scan_2')).success, true);
  assert.equal(api.post('getScans').data.length, 2);
  const full = api.post('getScan', { id: 'scan_1' }).data;
  assert.equal(full.networks[0].ssid, '=HYPERLINK("http://x")');
  assert.equal(full.device.os, 'Windows');
  assert.equal(api.sheets.get('NETWORKS').formulas, 0, 'tidak boleh ada formula');
  assert.equal(api.post('deleteScan', { id: 'scan_1' }, api.admin()).success, true);
  assert.equal(api.post('getScans').data.length, 1);
  assert.equal(api.post('getScan', { id: 'scan_1' }).code, 'NOT_FOUND');
  assert.equal(api.post('getScan', { id: 'scan_2' }).data.networks.length, 1);
});

test('data melebihi 1000 baris tetap tersimpan', () => {
  const api = createBackend();
  const many = Array.from({ length: 500 }, () => ({ channel: 1, band: '2.4' }));
  for (let i = 0; i < 3; i += 1) assert.equal(api.post('saveScan', scan(`scan_big${i}`, many)).success, true);
  assert.equal(api.post('getScan', { id: 'scan_big2' }).data.networks.length, 500);
});

test('keamanan: token, peran, timestamp, metode, validasi', () => {
  const api = createBackend();
  assert.equal(api.post('getScans', {}, 'salah').code, 'UNAUTHORIZED');
  assert.equal(api.post('getScans', {}, '').code, 'UNAUTHORIZED');
  assert.equal(api.post('deleteScan', { id: 'scan_1' }).code, 'UNAUTHORIZED');
  assert.equal(api.post('getScans', {}, api.token(), { timestamp: Date.now() - 3600000 }).code, 'STALE');
  assert.equal(api.get({ action: 'saveScan', token: api.token(), timestamp: String(Date.now()) }).code, 'METHOD_NOT_ALLOWED');
  assert.equal(api.get({ action: 'getScans', token: api.token(), timestamp: String(Date.now()) }).success, true);
  assert.equal(api.post('constructor').code, 'UNKNOWN_ACTION');
  assert.equal(api.rawPost('bukan json').code, 'BAD_REQUEST');
  assert.equal(api.rawPost('[1]').code, 'BAD_REQUEST');
  assert.equal(api.rawPost('x'.repeat(700000)).code, 'BAD_REQUEST');
  assert.equal(api.post('saveScan', scan('../x')).code, 'BAD_REQUEST');
  assert.equal(api.post('saveScan', { ...scan('scan_demo'), source: 'demo' }).code, 'BAD_REQUEST');
  const log = JSON.stringify(api.sheets.get('AUDIT_LOG').rows);
  assert.ok(log.includes('UNAUTHORIZED'));
  assert.ok(!log.includes(api.token()), 'token tidak boleh tercatat');
});

test('rate limit', () => {
  const api = createBackend();
  let last;
  for (let i = 0; i < 125; i += 1) last = api.post('getSettings');
  // Bila menit berganti di tengah loop, hitungan mulai ulang.
  assert.ok(last.code === 'RATE_LIMITED' || new Date().getSeconds() < 5);
});

test('laporan dan pengaturan', () => {
  const api = createBackend();
  const report = { id: 'rep_1', scanId: 'scan_1', createdAt: new Date().toISOString(), title: 'T', summary: 'S', recommendation: 'R', pdfUrl: 'javascript:alert(1)' };
  assert.equal(api.post('saveReport', report).success, true);
  assert.equal(api.post('saveReport', report).success, true);
  const reports = api.post('getReports').data;
  assert.equal(reports.length, 1);
  assert.equal(reports[0].pdfUrl, null);
  assert.equal(api.post('saveSettings', { settings: { domain: 'US' } }).code, 'UNAUTHORIZED');
  assert.equal(api.post('saveSettings', { settings: { domain: 'US', width: 40, apiToken: 'x' } }, api.admin()).success, true);
  assert.deepEqual(api.post('getSettings').data, { domain: 'US', width: 40 });
});
