/** Utilitas: respons JSON, validasi, rate limit, audit. */

function jsonResponse_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

/** Error yang pesannya aman ditampilkan ke klien. */
function apiError_(code, message) {
  var error = new Error(message);
  error.apiCode = code;
  return error;
}

function cleanText_(value, max) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
}

function cleanNumber_(value, min, max) {
  if (value === null || value === undefined || value === '') return '';
  var n = Number(value);
  return isFinite(n) && n >= min && n <= max ? n : '';
}

function requireId_(value) {
  var id = String(value || '');
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(id)) throw apiError_('BAD_REQUEST', 'ID tidak valid');
  return id;
}

function requireDate_(value) {
  var date = new Date(value);
  if (!value || isNaN(date.getTime())) throw apiError_('BAD_REQUEST', 'Tanggal tidak valid');
  return date.toISOString();
}

/** Perbandingan tanpa berhenti dini pada karakter pertama yang berbeda. */
function safeEquals_(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Penghitung per menit. Apps Script tidak memberi IP, jadi batas berlaku per peran. */
function checkRate_(bucket, limit) {
  var cache = CacheService.getScriptCache();
  var key = 'rate_' + bucket + '_' + Math.floor(Date.now() / 60000);
  var count = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(count), 120);
  if (count > limit) throw apiError_('RATE_LIMITED', 'Terlalu banyak permintaan. Coba lagi sebentar.');
}

/** Audit tanpa menyimpan token atau isi data. Kegagalan audit tidak menggagalkan request. */
function audit_(action, user, status, detail) {
  try {
    var sheet = getSheet_('AUDIT_LOG');
    appendRows_('AUDIT_LOG', [{
      timestamp: new Date().toISOString(),
      action: cleanText_(action, 40),
      user: cleanText_(user, 60) || 'anonymous',
      ip: 'N/A',
      status: status,
      detail: cleanText_(detail, 200)
    }]);
    var excess = sheet.getLastRow() - 1 - APP.AUDIT_MAX_ROWS;
    if (excess > 0) sheet.deleteRows(2, excess);
  } catch (error) {
    console.error('audit gagal: ' + error);
  }
}
