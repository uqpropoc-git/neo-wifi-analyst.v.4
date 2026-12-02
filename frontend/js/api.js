// Komunikasi dengan Google Apps Script. POST memakai text/plain supaya browser
// tidak mengirim preflight OPTIONS (Apps Script tidak melayaninya).
import { apiConfig } from './settings.js';
import { get, put, listScans, kvGet, kvSet } from './storage.js';

const TIMEOUT_MS = 30000;

export class ApiError extends Error {
  constructor(code, detail) { super(detail || code); this.code = code; }
}

async function send(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let body;
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, redirect: 'follow' });
    if (!response.ok) throw new ApiError('API', `HTTP ${response.status}`);
    body = await response.json();
  } catch (error) {
    console.error('[api]', error);
    if (error instanceof ApiError) throw error;
    throw new ApiError(error instanceof SyntaxError ? 'API' : 'OFFLINE', error.message);
  } finally {
    clearTimeout(timer);
  }
  if (!body.success) {
    console.error('[api]', body.error);
    throw new ApiError(body.code === 'UNAUTHORIZED' ? 'UNAUTHORIZED' : 'API', body.error);
  }
  return body.data;
}

export async function ping(settings) {
  const { url } = apiConfig(settings);
  if (!url) throw new ApiError('NOT_CONFIGURED');
  return send(`${url}?action=ping`, { method: 'GET' });
}

export async function call(settings, action, payload = {}, { admin = false } = {}) {
  const { url, token, adminToken } = apiConfig(settings);
  const key = admin ? adminToken : token;
  if (!url || !key) throw new ApiError('NOT_CONFIGURED');
  return send(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token: key, timestamp: Date.now(), user: settings.userName || '', payload }),
  });
}

export const canSync = (settings) => {
  const { url, token } = apiConfig(settings);
  return Boolean(url && token);
};

/** Bentuk yang dikirim ke server. Lokasi sengaja tidak ikut dikirim. */
export function toServerScan(scan, analysis) {
  const best = (band) => (analysis.recommendations[band].detected ? analysis.recommendations[band].best?.channel : null);
  return {
    id: scan.id,
    timestamp: scan.timestamp,
    deviceId: scan.deviceId,
    device: scan.device,
    source: scan.source,
    scanDuration: scan.duration,
    domain: scan.domain,
    healthScore: analysis.health?.score ?? null,
    bestChannel24: best('2.4'),
    bestChannel5: best('5'),
    bestChannel6: best('6'),
    networks: scan.networks,
  };
}

let syncing = null;

/** Mengirim scan dan laporan yang belum tersinkron. Data demo tidak dikirim. */
export function syncPending(settings, analyze) {
  syncing ||= (async () => {
    let sent = 0;
    if (!canSync(settings) || !navigator.onLine) return sent;
    for (const scan of (await listScans()).reverse()) {
      if (scan.synced || scan.demo || !scan.networks) continue;
      await call(settings, 'saveScan', toServerScan(scan, analyze(scan.networks)));
      const fresh = await get('scans', scan.id);
      if (fresh) await put('scans', { ...fresh, synced: true });
      sent += 1;
    }
    const queue = (await kvGet('pendingReports')) || [];
    while (queue.length) {
      const report = await get('reports', queue[0]);
      if (report) {
        await call(settings, 'saveReport', report);
        await put('reports', { ...report, synced: true });
        sent += 1;
      }
      queue.shift();
      await kvSet('pendingReports', queue);
    }
    return sent;
  })().finally(() => { syncing = null; });
  return syncing;
}
