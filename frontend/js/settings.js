// Pengaturan aplikasi. Disalin ke localStorage agar tema/bahasa terbaca seketika.
import { DEFAULT_THRESHOLDS } from './wifi-analyzer.js';
import { kvGet, kvSet } from './storage.js';

const MIRROR = 'neo.settings';

export const DEFAULT_SETTINGS = {
  apiUrl: '',
  apiToken: '',
  adminToken: '',
  userName: '',
  scannerMode: 'auto',
  domain: 'ID',
  custom: { '2.4': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], '5': [36, 40, 44, 48], '6': [1, 5, 9, 13] },
  thresholds: { ...DEFAULT_THRESHOLDS },
  width: 20,
  theme: 'system',
  autoRefresh: false,
  scanInterval: 60,
  demoMode: false,
  language: 'id',
};

const config = () => globalThis.APP_CONFIG || {};

export async function loadSettings() {
  const stored = (await kvGet('settings')) || {};
  const merged = { ...DEFAULT_SETTINGS, ...stored,
    thresholds: { ...DEFAULT_SETTINGS.thresholds, ...stored.thresholds },
    custom: { ...DEFAULT_SETTINGS.custom, ...stored.custom } };
  mirror(merged);
  return merged;
}

function mirror(settings) {
  try {
    localStorage.setItem(MIRROR, JSON.stringify({ theme: settings.theme, language: settings.language }));
  } catch { /* penyimpanan diblokir: abaikan */ }
}

export async function saveSettings(settings) {
  await kvSet('settings', settings);
  mirror(settings);
  applyTheme(settings.theme);
}

/** URL dan token efektif: isian pengguna mengalahkan config.js. */
export const apiConfig = (settings) => {
  const url = (settings.apiUrl || config().API_URL || '').trim();
  return {
    url: /^https:\/\/script\.google\.com\//.test(url) ? url : '',
    token: (settings.apiToken || config().API_TOKEN || '').trim(),
    adminToken: (settings.adminToken || '').trim(),
  };
};

export function applyTheme(theme) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export const analysisOptions = (settings) => ({
  domain: settings.domain, width: Number(settings.width), custom: settings.custom, thresholds: settings.thresholds,
});
