// Normalisasi data jaringan dan analisis hasil scan. Murni, tanpa DOM.
import { BANDS, getBand, getChannelFrequency, getChannelFromFrequency, getSpan,
  calculateChannelOverlap, signalWeight } from './channel-engine.js';
import { buildRecommendations, calculateHealthScore } from './recommendation-engine.js';
import { clamp, isNum, toNum, uid } from './utils.js';

export const DEFAULT_THRESHOLDS = { excellent: -50, good: -60, fair: -70, weak: -80 };

export function calculateRSSIQuality(rssi, thresholds = DEFAULT_THRESHOLDS) {
  if (!isNum(rssi)) return { level: null, percent: null };
  const level = rssi >= thresholds.excellent ? 'excellent'
    : rssi >= thresholds.good ? 'good'
      : rssi >= thresholds.fair ? 'fair'
        : rssi >= thresholds.weak ? 'weak' : 'veryweak';
  return { level, percent: Math.round(clamp(2 * (rssi + 100), 0, 100)) };
}

const text = (value, max = 120) => {
  if (value === null || value === undefined) return null;
  const s = String(value).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
  return s === '' || s === 'N/A' ? null : s;
};

/**
 * Menyamakan bentuk data dari semua sumber. Nilai yang tidak ada tetap null:
 * aplikasi tidak pernah mengarang data.
 */
export function normalizeNetwork(input, source, timestamp = new Date().toISOString()) {
  let frequency = toNum(input.frequency);
  let channel = toNum(input.channel) ?? getChannelFromFrequency(frequency);
  const band = getBand(frequency, channel, input.band);
  if (frequency === null && band) frequency = getChannelFrequency(channel, band);
  const bssid = text(input.bssid, 17);
  let rssi = toNum(input.rssi);
  if (rssi !== null && (rssi > 0 || rssi < -120)) rssi = null;
  const width = toNum(input.channelWidth ?? input.width);
  return {
    id: input.id || uid('net'),
    timestamp: input.timestamp || timestamp,
    ssid: text(input.ssid, 64) ?? '',
    bssid: bssid ? bssid.toUpperCase().replace(/-/g, ':') : null,
    rssi,
    rssiEstimated: Boolean(input.rssiEstimated),
    channel,
    frequency,
    band,
    channelWidth: width && width > 0 ? width : null,
    centerFrequency: toNum(input.centerFrequency) || null,
    security: text(input.security),
    standard: text(input.standard, 24),
    maxRate: toNum(input.maxRate),
    vendor: text(input.vendor, 64),
    noise: toNum(input.noise),
    signalQuality: calculateRSSIQuality(rssi).percent,
    source: input.source || source,
  };
}

/** Indeks interferensi yang diterima tiap AP dari AP lain pada rentang yang sama. */
function withInterference(networks, thresholds) {
  const spans = networks.map(getSpan);
  return networks.map((net, i) => {
    let index = 0;
    let neighbors = 0;
    networks.forEach((other, j) => {
      if (i === j || other.band !== net.band) return;
      const overlap = calculateChannelOverlap(spans[i], spans[j]);
      if (!overlap) return;
      neighbors += 1;
      index += signalWeight(other.rssi) * overlap * (other.channel === net.channel ? 1 : 1.5);
    });
    const interferenceLevel = index >= 2.5 ? 'high' : index >= 1 ? 'medium' : 'low';
    return { ...net, neighbors, interferenceIndex: Math.round(index * 10) / 10, interferenceLevel,
      signalLevel: calculateRSSIQuality(net.rssi, thresholds).level };
  });
}

export function analyzeNetworks(rawNetworks, options = {}) {
  const thresholds = options.thresholds || DEFAULT_THRESHOLDS;
  const networks = withInterference(rawNetworks, thresholds);
  const count = (band) => networks.filter((n) => n.band === band).length;
  const levels = networks.map((n) => n.rssi).filter(isNum);
  const recommendations = buildRecommendations(networks, options);
  const congestion = {};
  for (const band of BANDS) {
    const used = new Map();
    networks.filter((n) => n.band === band && isNum(n.channel))
      .forEach((n) => used.set(n.channel, (used.get(n.channel) || 0) + 1));
    congestion[band] = [...used].sort((a, b) => a[0] - b[0]).map(([channel, aps]) => ({ channel, aps }));
  }
  return {
    networks,
    total: networks.length,
    band24: count('2.4'),
    band5: count('5'),
    band6: count('6'),
    unknownBand: networks.filter((n) => !n.band).length,
    averageRssi: levels.length ? Math.round(levels.reduce((a, b) => a + b, 0) / levels.length) : null,
    congestion,
    interference: {
      high: networks.filter((n) => n.interferenceLevel === 'high').length,
      medium: networks.filter((n) => n.interferenceLevel === 'medium').length,
      low: networks.filter((n) => n.interferenceLevel === 'low').length,
    },
    recommendations,
    health: calculateHealthScore(networks, recommendations),
    estimated: {
      rssi: networks.some((n) => n.rssiEstimated),
      width: networks.some((n) => n.channelWidth === null),
    },
  };
}
