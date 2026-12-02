/** Akses Google Sheets. Semua teks disimpan sebagai teks murni (anti formula injection). */

function getSpreadsheet_() {
  var id = getProperty_('SPREADSHEET_ID');
  var book = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!book) throw new Error('Spreadsheet tidak ditemukan. Isi Script Property SPREADSHEET_ID.');
  return book;
}

function getSheet_(name) {
  var sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) throw new Error('Sheet ' + name + ' belum ada. Jalankan setupDatabase().');
  return sheet;
}

/**
 * Jalankan sekali dari editor Apps Script. Aman diulang: data lama tidak dihapus.
 * Membuat sheet, header, dan token bila belum ada.
 */
function setupDatabase() {
  var book = getSpreadsheet_();
  Object.keys(SHEETS).forEach(function (name) {
    var sheet = book.getSheetByName(name) || book.insertSheet(name);
    var headers = SHEETS[name];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#0b1b3a').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  });
  upsert_('CONFIG', 'key', { key: 'schemaVersion', value: '1' });
  upsert_('CONFIG', 'key', { key: 'appVersion', value: APP.VERSION });

  var properties = PropertiesService.getScriptProperties();
  ['API_TOKEN', 'ADMIN_TOKEN'].forEach(function (key) {
    if (!properties.getProperty(key)) {
      properties.setProperty(key, (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40));
    }
  });
  Logger.log('Database siap.');
  Logger.log('Token operator (API_TOKEN): ' + properties.getProperty('API_TOKEN'));
  Logger.log('Token admin (ADMIN_TOKEN): ' + properties.getProperty('ADMIN_TOKEN'));
}

// Apostrof di depan membuat Sheets menyimpan nilai apa adanya sebagai teks,
// sehingga SSID seperti "=HYPERLINK(...)" atau "007" tidak dievaluasi/diubah.
function encodeCell_(value) {
  if (value === null || value === undefined || value === '') return '';
  return typeof value === 'string' ? "'" + value : value;
}

function toRow_(name, record) {
  return SHEETS[name].map(function (header) { return encodeCell_(record[header]); });
}

function writeRows_(sheet, startRow, rows) {
  var missing = startRow + rows.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
}

function appendRows_(name, records) {
  if (!records.length) return;
  var sheet = getSheet_(name);
  writeRows_(sheet, sheet.getLastRow() + 1, records.map(function (r) { return toRow_(name, r); }));
}

function readAll_(name) {
  var sheet = getSheet_(name);
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var headers = SHEETS[name];
  return sheet.getRange(2, 1, last - 1, headers.length).getValues().map(function (row) {
    var record = {};
    headers.forEach(function (header, i) {
      var value = row[i];
      record[header] = value === '' ? null : value instanceof Date ? value.toISOString() : value;
    });
    return record;
  });
}

/** Menulis ulang sheet tanpa baris yang cocok. */
function deleteWhere_(name, field, value) {
  var rows = readAll_(name);
  var kept = rows.filter(function (r) { return String(r[field]) !== String(value); });
  if (kept.length === rows.length) return 0;
  var sheet = getSheet_(name);
  sheet.getRange(2, 1, rows.length, SHEETS[name].length).clearContent();
  if (kept.length) writeRows_(sheet, 2, kept.map(function (r) { return toRow_(name, r); }));
  return rows.length - kept.length;
}

function upsert_(name, keyField, record) {
  var rows = readAll_(name);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][keyField]) === String(record[keyField])) {
      var merged = {};
      SHEETS[name].forEach(function (h) { merged[h] = h in record ? record[h] : rows[i][h]; });
      writeRows_(getSheet_(name), i + 2, [toRow_(name, merged)]);
      return;
    }
  }
  appendRows_(name, [record]);
}

/** Satu penulis dalam satu waktu. */
function withLock_(job) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw apiError_('BUSY', 'Server sibuk, coba lagi.');
  try {
    var result = job();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}
