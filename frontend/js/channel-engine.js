// Logika frekuensi dan channel. Murni (tanpa DOM) sehingga bisa diuji di Node.
import { clamp, isNum } from './utils.js';

const range = (from, to, step = 4) => {
  const out = [];
  for (let c = from; c <= to; c += step) out.push(c);
  return out;
};

/**
 * Daftar channel 20 MHz per regulatory domain. Aturan radio dapat berubah:
 * cocokkan kembali dengan regulasi terbaru, atau pakai domain "custom".
 * ID mengacu pada Kepmen Komdigi No. 12 Tahun 2025.
 */
export const DOMAINS = {
  ID: { name: 'Indonesia', '2.4': range(1, 13, 1), '5': [...range(36, 64), ...range(149, 161)], '6': range(1, 93) },
  US: { name: 'United States', '2.4': range(1, 11, 1), '5': [...range(36, 64), ...range(100, 144), ...range(149, 165)], '6': range(1, 233) },
  EU: { name: 'Europe (ETSI)', '2.4': range(1, 13, 1), '5': [...range(36, 64), ...range(100, 140)], '6': range(1, 93) },
  JP: { name: 'Japan', '2.4': range(1, 13, 1), '5': [...range(36, 64), ...range(100, 144)], '6': range(1, 93) },
  CUSTOM: { name: 'Custom', '2.4': range(1, 13, 1), '5': range(36, 48), '6': range(1, 93) },
};

export const BANDS = ['2.4', '5', '6'];

export function getAllowedChannels(band, domain = 'ID', custom = null) {
  if (domain === 'CUSTOM' && custom && Array.isArray(custom[band])) return custom[band];
  return (DOMAINS[domain] || DOMAINS.ID)[band] || [];
}

export function getBand(frequency, channel = null, hint = null) {
  if (isNum(frequency)) {
    if (frequency >= 2400 && frequency <= 2500) return '2.4';
    if (frequency >= 4900 && frequency < 5925) return '5';
    if (frequency >= 5925 && frequency <= 7125) return '6';
  }
  const h = String(hint ?? '').replace(/\s|ghz/gi, '');
  if (BANDS.includes(h)) return h;
  // Nomor channel 6 GHz tumpang tindih dengan band lain, jadi tanpa frekuensi
  // atau petunjuk band hanya 2.4/5 GHz yang bisa ditebak.
  if (isNum(channel)) {
    if (channel >= 1 && channel <= 14) return '2.4';
    if (channel >= 32 && channel <= 177) return '5';
  }
  return null;
}

export function getChannelFrequency(channel, band) {
  if (!isNum(channel)) return null;
  if (band === '2.4') return channel === 14 ? 2484 : channel >= 1 && channel <= 13 ? 2407 + 5 * channel : null;
  if (band === '5') return 5000 + 5 * channel;
  if (band === '6') return channel === 2 ? 5935 : 5950 + 5 * channel;
  return null;
}

export function getChannelFromFrequency(frequency) {
  if (!isNum(frequency)) return null;
  if (frequency === 2484) return 14;
  if (frequency === 5935) return 2;
  const band = getBand(frequency);
  if (!band) return null;
  const base = { '2.4': 2407, '5': 5000, '6': 5950 }[band];
  return Math.round((frequency - base) / 5);
}

/** Awal blok bonding 5/6 GHz yang memuat channel utama. */
function bondingBlock(channel, band, width) {
  const count = Math.max(1, Math.round(width / 20));
  const start = band === '6' ? 1 : channel >= 149 ? 149 : channel >= 100 ? 100 : 36;
  const index = Math.floor((channel - start) / 4);
  const first = start + Math.floor(index / count) * count * 4;
  return Array.from({ length: count }, (_, i) => first + i * 4);
}

/** Rentang frekuensi (MHz) yang ditempati sebuah AP atau kandidat channel. */
export function getSpan({ channel, band, frequency, channelWidth, centerFrequency }) {
  const primary = isNum(frequency) ? frequency : getChannelFrequency(channel, band);
  if (!isNum(primary)) return null;
  const width = isNum(channelWidth) && channelWidth > 0 ? channelWidth : 20;
  let center = primary;
  let occupied = width;
  if (band === '2.4') {
    // 20 MHz di 2.4 GHz dihitung 22 MHz agar kebocoran tepi ikut terhitung.
    if (width <= 20) occupied = 22;
    else center = isNum(centerFrequency) ? centerFrequency : primary + (channel <= 7 ? 10 : -10);
  } else if (width > 20) {
    if (isNum(centerFrequency)) center = centerFrequency;
    else if (width <= 160 && isNum(channel)) {
      const block = bondingBlock(channel, band, width);
      center = (getChannelFrequency(block[0], band) + getChannelFrequency(block[block.length - 1], band)) / 2;
    }
  }
  return { low: center - occupied / 2, high: center + occupied / 2, center, width };
}

/** Bagian dari rentang target (0..1) yang tertutup rentang lain. */
export function calculateChannelOverlap(target, other) {
  if (!target || !other) return 0;
  const shared = Math.min(target.high, other.high) - Math.max(target.low, other.low);
  return shared <= 0 ? 0 : clamp(shared / (target.high - target.low), 0, 1);
}

/** Bobot dampak 0..1 dari kekuatan sinyal: -95 dBm = 0, -35 dBm = 1. */
export const signalWeight = (rssi) => (isNum(rssi) ? clamp((rssi + 95) / 60, 0, 1) : 0.5);

export function calculateChannelCongestion(candidate, networks) {
  const span = getSpan(candidate);
  const result = { sameChannel: 0, adjacent: 0, wide: 0, aps: 0, strongest: 0, noise: null,
    penalty: { same: 0, adjacent: 0, overlap: 0, density: 0, interference: 0, noise: 0 } };
  const noises = [];
  for (const net of networks) {
    if (net.band !== candidate.band) continue;
    const overlap = calculateChannelOverlap(span, getSpan(net));
    if (!overlap) continue;
    const weight = signalWeight(net.rssi);
    result.aps += 1;
    result.strongest = Math.max(result.strongest, weight);
    if (net.channel === candidate.channel) {
      result.sameChannel += 1;
      result.penalty.same += weight * 12;
    } else {
      // Tumpang tindih sebagian lebih merugikan daripada berbagi channel yang sama.
      result.adjacent += 1;
      result.penalty.adjacent += weight * overlap * 18;
    }
    if (net.channelWidth > 20) {
      result.wide += 1;
      result.penalty.overlap += weight * overlap * 4;
    }
    if (isNum(net.noise) && net.channel === candidate.channel) noises.push(net.noise);
  }
  result.penalty.density = result.aps * 2;
  result.penalty.interference = result.strongest * 10;
  if (noises.length) {
    result.noise = noises.reduce((a, b) => a + b, 0) / noises.length;
    result.penalty.noise = clamp(result.noise + 90, 0, 20);
  }
  return result;
}

export const isDfs = (channel, band) => band === '5' && channel >= 52 && channel <= 144;
export const isPsc = (channel, band) => band === '6' && channel >= 5 && (channel - 5) % 16 === 0;

/** Skor 0..100. Semakin kecil total penalti, semakin tinggi skor. */
export function calculateChannelScore(candidate, networks) {
  const detail = calculateChannelCongestion(candidate, networks);
  let total = Object.values(detail.penalty).reduce((a, b) => a + b, 0);
  const dfs = isDfs(candidate.channel, candidate.band);
  if (dfs) total += 3;
  const score = Math.round(100 * Math.exp(-total / 60));
  return { ...candidate, ...detail, dfs, psc: isPsc(candidate.channel, candidate.band), total, score,
    category: categorize(score) };
}

export function categorize(score) {
  if (score >= 70) return 'good';
  if (score >= 50) return 'moderate';
  if (score >= 30) return 'busy';
  return 'high';
}

/**
 * Kandidat channel utama. Untuk lebar > 20 MHz hanya blok yang seluruhnya
 * diizinkan domain yang dipakai. 2.4 GHz selalu dinilai pada 20 MHz.
 */
export function getCandidates(band, width = 20, domain = 'ID', custom = null) {
  const allowed = getAllowedChannels(band, domain, custom);
  const channelWidth = band === '2.4' ? 20 : width;
  return allowed
    .filter((ch) => channelWidth <= 20 || bondingBlock(ch, band, channelWidth).every((c) => allowed.includes(c)))
    .map((channel) => ({
      channel, band, channelWidth,
      block: channelWidth <= 20 ? channel : bondingBlock(channel, band, channelWidth)[0],
    }));
}
