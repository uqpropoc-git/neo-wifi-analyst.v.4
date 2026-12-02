// Peringkat channel, alasan rekomendasi, dan skor kesehatan jaringan nirkabel.
import { BANDS, getCandidates, calculateChannelScore } from './channel-engine.js';
import { clamp, isNum } from './utils.js';

const PREFERRED_24 = [1, 6, 11];

export function scoreBand(networks, band, options = {}) {
  const { domain = 'ID', width = 20, custom = null } = options;
  return getCandidates(band, width, domain, custom).map((c) => calculateChannelScore(c, networks));
}

/** Urutkan kandidat. Pada 2.4 GHz hanya 1/6/11 yang direkomendasikan bila tersedia. */
export function rankChannels(scores, band) {
  let pool = scores;
  if (band === '2.4') {
    const preferred = scores.filter((s) => PREFERRED_24.includes(s.channel));
    if (preferred.length) pool = preferred;
  }
  const ranked = [...pool].sort((a, b) =>
    b.score - a.score || a.total - b.total || Number(a.dfs) - Number(b.dfs)
    || Number(b.psc) - Number(a.psc) || a.channel - b.channel);
  // Satu rekomendasi per blok bonding agar alternatif benar-benar berbeda.
  const seen = new Set();
  return ranked.filter((s) => (seen.has(s.block) ? false : seen.add(s.block)));
}

/** Alasan dikembalikan sebagai kode + parameter agar bisa diterjemahkan UI/PDF. */
export function explain(item) {
  const reasons = [];
  if (item.aps === 0) reasons.push({ code: 'reasonEmpty' });
  else {
    reasons.push({ code: item.aps <= 2 ? 'reasonLowDensity' : 'reasonDensity', n: item.aps });
    reasons.push(item.adjacent === 0 ? { code: 'reasonNoAdjacent' } : { code: 'reasonAdjacent', n: item.adjacent });
    reasons.push(item.sameChannel === 0 ? { code: 'reasonNoSame' } : { code: 'reasonSame', n: item.sameChannel });
    reasons.push({ code: item.strongest < 0.45 ? 'reasonWeakNeighbors' : 'reasonStrongNeighbors' });
  }
  if (item.wide > 0) reasons.push({ code: 'reasonWide', n: item.wide });
  if (item.dfs) reasons.push({ code: 'reasonDfs' });
  if (item.psc) reasons.push({ code: 'reasonPsc' });
  return reasons;
}

export function getBestChannel(networks, band, options) {
  const best = rankChannels(scoreBand(networks, band, options), band)[0];
  return best ? { ...best, reasons: explain(best) } : null;
}

export function getAlternativeChannels(networks, band, options, count = 2) {
  return rankChannels(scoreBand(networks, band, options), band)
    .slice(1, 1 + count)
    .map((item) => ({ ...item, reasons: explain(item) }));
}

export function buildRecommendations(networks, options) {
  return Object.fromEntries(BANDS.map((band) => {
    const list = rankChannels(scoreBand(networks, band, options), band)
      .slice(0, 3)
      .map((item) => ({ ...item, reasons: explain(item) }));
    return [band, { list, best: list[0] || null, detected: networks.filter((n) => n.band === band).length }];
  }));
}

/**
 * Heuristik 0..100: 50% skor channel terbaik pada band yang terdeteksi,
 * 30% proporsi AP tanpa interferensi tinggi, 20% kualitas sinyal terkuat.
 */
export function calculateHealthScore(networks, recommendations) {
  if (!networks.length) return null;
  const bandScores = BANDS.map((b) => recommendations[b])
    .filter((r) => r.detected && r.best).map((r) => r.best.score);
  const channel = bandScores.length ? bandScores.reduce((a, b) => a + b, 0) / bandScores.length : 50;
  const calm = 100 * (1 - networks.filter((n) => n.interferenceLevel === 'high').length / networks.length);
  const levels = networks.map((n) => n.rssi).filter(isNum);
  const signal = levels.length ? clamp(2 * (Math.max(...levels) + 100), 0, 100) : 50;
  const score = Math.round(0.5 * channel + 0.3 * calm + 0.2 * signal);
  const category = score >= 85 ? 'excellent' : score >= 70 ? 'good' : score >= 55 ? 'fair' : score >= 35 ? 'poor' : 'critical';
  return { score, category };
}
