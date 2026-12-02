/** Konfigurasi backend NEO WiFi Analyst. Rahasia disimpan di Script Properties. */
var APP = {
  NAME: 'NEO WiFi Analyst',
  VERSION: '1.0.0',
  MAX_BODY: 600000,          // karakter
  MAX_NETWORKS: 500,
  MAX_SKEW_MS: 5 * 60 * 1000, // toleransi jam klien
  RATE_PER_MINUTE: 120,
  FAILED_PER_MINUTE: 30,
  AUDIT_MAX_ROWS: 5000
};

var SHEETS = {
  CONFIG: ['key', 'value'],
  USERS: ['id', 'name', 'role', 'active', 'createdAt'],
  SCANS: ['id', 'timestamp', 'deviceId', 'scanDuration', 'networkCount', 'bestChannel24', 'bestChannel5', 'bestChannel6', 'createdBy'],
  NETWORKS: ['id', 'scanId', 'ssid', 'bssid', 'rssi', 'channel', 'frequency', 'band', 'width', 'security', 'standard', 'maxRate', 'vendor', 'noise', 'signalQuality', 'rssiEstimated', 'centerFrequency'],
  REPORTS: ['id', 'scanId', 'createdAt', 'title', 'summary', 'recommendation', 'pdfUrl'],
  SETTINGS: ['key', 'value', 'updatedAt', 'updatedBy'],
  AUDIT_LOG: ['timestamp', 'action', 'user', 'ip', 'status', 'detail'],
  DEVICE_INFO: ['deviceId', 'os', 'browser', 'deviceType', 'model', 'firstSeen', 'lastSeen'],
  SCAN_SESSIONS: ['scanId', 'deviceId', 'source', 'domain', 'healthScore', 'startedAt', 'durationMs', 'receivedAt']
};

/** role minimum tiap action; write = hanya boleh lewat POST. */
var ACTIONS = {
  ping: { role: 'public', write: false },
  getScans: { role: 'operator', write: false },
  getScan: { role: 'operator', write: false },
  getReports: { role: 'operator', write: false },
  getSettings: { role: 'operator', write: false },
  saveScan: { role: 'operator', write: true },
  saveReport: { role: 'operator', write: true },
  saveSettings: { role: 'admin', write: true },
  deleteScan: { role: 'admin', write: true }
};

function getProperty_(name) {
  return PropertiesService.getScriptProperties().getProperty(name);
}
