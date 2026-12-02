// Fungsi bantu umum. Tidak bergantung pada modul lain.

export const NA = 'N/A';

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const isNum = (value) => typeof value === 'number' && Number.isFinite(value);

export const toNum = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

export const show = (value, suffix = '') =>
  value === null || value === undefined || value === '' ? NA : `${value}${suffix}`;

export const uid = (prefix) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function debounce(fn, wait = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

/** Menandai string yang memang berupa markup tepercaya (dibuat oleh aplikasi). */
export const raw = (value) => new SafeHtml(String(value));

/**
 * Template HTML yang otomatis meng-escape setiap nilai. SSID berasal dari luar
 * dan bisa berisi markup, jadi seluruh tampilan wajib lewat fungsi ini.
 */
export function html(strings, ...values) {
  const render = (v) => {
    if (Array.isArray(v)) return v.map(render).join('');
    if (v instanceof SafeHtml) return v.value;
    if (v === false || v === null || v === undefined) return '';
    return escapeHtml(v);
  };
  return new SafeHtml(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ''), ''));
}

export const formatDate = (iso, lang = 'id') =>
  iso ? new Date(iso).toLocaleDateString(lang === 'en' ? 'en-GB' : 'id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : NA;

export const formatTime = (iso, lang = 'id') =>
  iso ? new Date(iso).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'id-ID', { hour: '2-digit', minute: '2-digit' }) : NA;

export const formatDateTime = (iso, lang = 'id') =>
  iso ? `${formatDate(iso, lang)} ${formatTime(iso, lang)}` : NA;
