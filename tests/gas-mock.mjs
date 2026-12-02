// Tiruan minimal layanan Google Apps Script agar backend bisa diuji di Node.
// Meniru perilaku yang penting: apostrof = teks murni, batas baris sheet.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';

class Sheet {
  constructor(name) { this.name = name; this.rows = []; this.maxRows = 1000; this.formulas = 0; }
  getLastRow() {
    for (let i = this.rows.length - 1; i >= 0; i -= 1) if (this.rows[i]?.some((v) => v !== '')) return i + 1;
    return 0;
  }
  getMaxRows() { return this.maxRows; }
  insertRowsAfter(_, n) { this.maxRows += n; }
  deleteRows(start, n) { this.rows.splice(start - 1, n); }
  setFrozenRows() {}
  getRange(row, col, numRows, numCols) {
    if (row + numRows - 1 > this.maxRows) throw new Error('Range di luar batas sheet');
    const sheet = this;
    const range = {
      setValues(values) {
        if (values.length !== numRows || values.some((v) => v.length !== numCols)) throw new Error('Ukuran range salah');
        values.forEach((line, i) => {
          sheet.rows[row - 1 + i] ||= [];
          line.forEach((v, j) => {
            if (typeof v === 'string' && v.startsWith('=')) sheet.formulas += 1;
            sheet.rows[row - 1 + i][col - 1 + j] = typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v;
          });
        });
        return range;
      },
      getValues: () => Array.from({ length: numRows }, (_, i) =>
        Array.from({ length: numCols }, (_, j) => sheet.rows[row - 1 + i]?.[col - 1 + j] ?? '')),
      clearContent() {
        for (let i = 0; i < numRows; i += 1) for (let j = 0; j < numCols; j += 1) if (sheet.rows[row - 1 + i]) sheet.rows[row - 1 + i][col - 1 + j] = '';
        return range;
      },
      setFontWeight: () => range, setBackground: () => range, setFontColor: () => range,
    };
    return range;
  }
}

export function createBackend() {
  const sheets = new Map();
  const properties = new Map();
  const cache = new Map();
  const book = {
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n) => { const s = new Sheet(n); sheets.set(n, s); return s; },
  };
  const context = vm.createContext({
    console: { log() {}, warn() {}, error() {} },
    Logger: { log() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, openById: () => book, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => properties.get(k) ?? null, setProperty: (k, v) => properties.set(k, v) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ setMimeType() { return this; }, getContent: () => text }) },
    Utilities: { getUuid: () => randomUUID() },
  });
  for (const file of ['Config', 'Utils', 'Database', 'Api', 'Code']) {
    vm.runInContext(readFileSync(new URL(`../backend/${file}.gs`, import.meta.url), 'utf8'), context, { filename: `${file}.gs` });
  }
  context.setupDatabase();
  const parse = (output) => JSON.parse(output.getContent());
  return {
    sheets,
    properties,
    context,
    token: () => properties.get('API_TOKEN'),
    admin: () => properties.get('ADMIN_TOKEN'),
    get: (parameter) => parse(context.doGet({ parameter })),
    rawPost: (contents) => parse(context.doPost({ postData: { contents } })),
    post(action, payload = {}, token = properties.get('API_TOKEN'), extra = {}) {
      return this.rawPost(JSON.stringify({ action, token, timestamp: Date.now(), payload, ...extra }));
    },
  };
}
