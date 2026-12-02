/** Handler tiap action. Menerima payload yang belum dipercaya. */

var HANDLERS = {
  ping: function () {
    return { app: APP.NAME, version: APP.VERSION, time: new Date().toISOString() };
  },

  saveScan: function (payload, user) {
    var id = requireId_(payload.id);
    var timestamp = requireDate_(payload.timestamp);
    var networks = payload.networks;
    if (!Array.isArray(networks) || networks.length > APP.MAX_NETWORKS) throw apiError_('BAD_REQUEST', 'Daftar jaringan tidak valid');
    if (payload.source === 'demo') throw apiError_('BAD_REQUEST', 'Data demo tidak disimpan di server');
    var deviceId = cleanText_(payload.deviceId, 64);
    var device = payload.device || {};
    var rows = networks.map(function (n, i) {
      if (!n || typeof n !== 'object') throw apiError_('BAD_REQUEST', 'Jaringan tidak valid');
      var bssid = cleanText_(n.bssid, 17);
      return {
        id: id + '-' + (i + 1), scanId: id, ssid: cleanText_(n.ssid, 64),
        bssid: /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(bssid) ? bssid : '',
        rssi: cleanNumber_(n.rssi, -120, 0), channel: cleanNumber_(n.channel, 1, 233),
        frequency: cleanNumber_(n.frequency, 2400, 7125),
        band: ['2.4', '5', '6'].indexOf(String(n.band)) >= 0 ? String(n.band) : '',
        width: cleanNumber_(n.channelWidth, 1, 320), security: cleanText_(n.security, 120),
        standard: cleanText_(n.standard, 24), maxRate: cleanNumber_(n.maxRate, 0, 100000),
        vendor: cleanText_(n.vendor, 64), noise: cleanNumber_(n.noise, -150, 0),
        signalQuality: cleanNumber_(n.signalQuality, 0, 100),
        rssiEstimated: n.rssiEstimated ? 'yes' : 'no',
        centerFrequency: cleanNumber_(n.centerFrequency, 2400, 7125)
      };
    });

    return withLock_(function () {
      var exists = readAll_('SCANS').some(function (s) { return s.id === id; });
      if (exists) return { id: id, duplicate: true }; // pengiriman ulang saat sinkronisasi aman
      // Baris SCANS ditulis terakhir; sisa percobaan gagal dibersihkan dulu.
      deleteWhere_('NETWORKS', 'scanId', id);
      deleteWhere_('SCAN_SESSIONS', 'scanId', id);
      appendRows_('NETWORKS', rows);
      var now = new Date().toISOString();
      appendRows_('SCAN_SESSIONS', [{
        scanId: id, deviceId: deviceId, source: cleanText_(payload.source, 20), domain: cleanText_(payload.domain, 10),
        healthScore: cleanNumber_(payload.healthScore, 0, 100), startedAt: timestamp,
        durationMs: cleanNumber_(payload.scanDuration, 0, 3600000), receivedAt: now
      }]);
      if (deviceId) {
        var known = readAll_('DEVICE_INFO').some(function (d) { return d.deviceId === deviceId; });
        var record = {
          deviceId: deviceId, os: cleanText_(device.os, 40), browser: cleanText_(device.browser, 40),
          deviceType: cleanText_(device.type, 20), model: cleanText_(device.model, 60), lastSeen: now
        };
        if (!known) record.firstSeen = now;
        upsert_('DEVICE_INFO', 'deviceId', record);
      }
      appendRows_('SCANS', [{
        id: id, timestamp: timestamp, deviceId: deviceId,
        scanDuration: cleanNumber_(payload.scanDuration, 0, 3600000), networkCount: rows.length,
        bestChannel24: cleanNumber_(payload.bestChannel24, 1, 233), bestChannel5: cleanNumber_(payload.bestChannel5, 1, 233),
        bestChannel6: cleanNumber_(payload.bestChannel6, 1, 233), createdBy: user
      }]);
      return { id: id, networkCount: rows.length };
    });
  },

  getScans: function (payload) {
    var limit = Math.min(Math.max(Number(payload.limit) || 50, 1), 200);
    return readAll_('SCANS').sort(function (a, b) { return String(b.timestamp).localeCompare(String(a.timestamp)); }).slice(0, limit);
  },

  getScan: function (payload) {
    var id = requireId_(payload.id);
    var scan = readAll_('SCANS').filter(function (s) { return s.id === id; })[0];
    if (!scan) throw apiError_('NOT_FOUND', 'Scan tidak ditemukan');
    var session = readAll_('SCAN_SESSIONS').filter(function (s) { return s.scanId === id; })[0] || {};
    var device = readAll_('DEVICE_INFO').filter(function (d) { return d.deviceId === scan.deviceId; })[0] || {};
    scan.source = session.source || null;
    scan.domain = session.domain || null;
    scan.device = { os: device.os, browser: device.browser, type: device.deviceType, model: device.model };
    scan.networks = readAll_('NETWORKS').filter(function (n) { return n.scanId === id; }).map(function (n) {
      n.rssiEstimated = n.rssiEstimated === 'yes';
      return n;
    });
    return scan;
  },

  deleteScan: function (payload) {
    var id = requireId_(payload.id);
    return withLock_(function () {
      var removed = deleteWhere_('SCANS', 'id', id);
      ['NETWORKS', 'SCAN_SESSIONS', 'REPORTS'].forEach(function (name) { deleteWhere_(name, 'scanId', id); });
      if (!removed) throw apiError_('NOT_FOUND', 'Scan tidak ditemukan');
      return { id: id, deleted: true };
    });
  },

  saveReport: function (payload) {
    var url = cleanText_(payload.pdfUrl, 500);
    var record = {
      id: requireId_(payload.id), scanId: requireId_(payload.scanId), createdAt: requireDate_(payload.createdAt),
      title: cleanText_(payload.title, 150), summary: cleanText_(payload.summary, 2000),
      recommendation: cleanText_(payload.recommendation, 1000), pdfUrl: /^https:\/\//.test(url) ? url : ''
    };
    return withLock_(function () {
      upsert_('REPORTS', 'id', record);
      return { id: record.id };
    });
  },

  getReports: function () {
    return readAll_('REPORTS').sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0, 200);
  },

  getSettings: function () {
    var result = {};
    readAll_('SETTINGS').forEach(function (row) {
      try { result[row.key] = JSON.parse(row.value); } catch (error) { console.warn('Setting rusak: ' + row.key); }
    });
    return result;
  },

  saveSettings: function (payload, user) {
    var allowed = ['domain', 'width', 'thresholds', 'custom'];
    var settings = payload.settings;
    if (!settings || typeof settings !== 'object') throw apiError_('BAD_REQUEST', 'Pengaturan tidak valid');
    return withLock_(function () {
      var saved = [];
      allowed.forEach(function (key) {
        if (settings[key] === undefined) return;
        var value = JSON.stringify(settings[key]);
        if (value.length > 5000) throw apiError_('BAD_REQUEST', 'Pengaturan terlalu besar');
        upsert_('SETTINGS', 'key', { key: key, value: value, updatedAt: new Date().toISOString(), updatedBy: user });
        saved.push(key);
      });
      return { saved: saved };
    });
  }
};
