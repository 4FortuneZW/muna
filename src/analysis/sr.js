import { logger } from '../core/logger.js';
import { SRZoneRepository } from '../db/repositories/sr-zone.repository.js';

const log = logger.scope('sr');

/**
 * SRDetector — Task 3.3 plan.md:
 *   - Pivot points (classic)
 *   - Fractal-based S/R detection (Bill Williams 5-bar fractal)
 *   - Moving averages sebagai dynamic S/R (EMA 20/50/200)
 *   - Clustering level dalam toleransi 0.5%
 *   - Simpan zona ke DB + kembalikan daftar zona.
 */
export class SRDetector {
  #tolerancePercent = 0.5;

  /**
   * Deteksi S/R dari data OHLC + volume profil opsional.
   * Data item: { open, high, low, close, volume? }
   */
  detect(symbol, data, { volumeProfile = null, persist = true } = {}) {
    try {
      if (!Array.isArray(data) || data.length < 5) {
        log.debug('data kurang untuk deteksi S/R', { symbol, count: data?.length });
        return [];
      }

      const pivotZones = this.#calculatePivotPoints(data);
      const fractalZones = this.#detectFractals(data);
      const maZones = this.#calculateMALevels(data);
      let zones = [...pivotZones, ...fractalZones, ...maZones];

      if (volumeProfile && typeof volumeProfile.poc === 'number') {
        zones = zones.concat(this.#addVolumeZones(volumeProfile));
      }

      const clustered = this.#clusterLevels(zones, this.#tolerancePercent);
      const deduped = this.#deduplicate(clustered);

      if (persist && deduped.length > 0) {
        SRZoneRepository.insertMany({ symbol, zones: deduped });
        log.info('S/R zones diperbarui', { symbol, count: deduped.length });
      }

      return deduped;
    } catch (err) {
      log.error('gagal deteksi S/R', { symbol, error: err?.message ?? String(err) });
      return [];
    }
  }

  /**
   * Classic pivot points dari OHLC terakhir.
   * P = (H + L + C) / 3
   * R1 = 2P - L, S1 = 2P - H
   * R2 = P + (H - L), S2 = P - (H - L)
   * R3 = H + 2(P - L), S3 = L - 2(H - P)
   */
  #calculatePivotPoints(data) {
    const last = data[data.length - 1];
    const high = last.high ?? last.h;
    const low = last.low ?? last.l;
    const close = last.close ?? last.c;
    if (high == null || low == null || close == null) return [];

    const p = (high + low + close) / 3;
    const range = high - low;
    return [
      { price: p + range, type: 'resistance', strength: 0.6, method: 'pivot', label: 'R1' },
      { price: p - range, type: 'support', strength: 0.6, method: 'pivot', label: 'S1' },
      { price: p + 2 * range, type: 'resistance', strength: 0.4, method: 'pivot', label: 'R2' },
      { price: p - 2 * range, type: 'support', strength: 0.4, method: 'pivot', label: 'S2' },
      { price: high + 2 * (p - low), type: 'resistance', strength: 0.3, method: 'pivot', label: 'R3' },
      { price: low - 2 * (high - p), type: 'support', strength: 0.3, method: 'pivot', label: 'S3' },
    ];
  }

  /**
   * Bill Williams 5-bar fractal:
   * - Bullish fractal (support): low dengan 2 higher-lows di kiri & kanan.
   * - Bearish fractal (resistance): high dengan 2 lower-highs di kiri & kanan.
   */
  #detectFractals(data) {
    const zones = [];
    const len = data.length;
    if (len < 5) return zones;

    for (let i = 2; i < len - 2; i += 1) {
      const c = data[i];
      const prev2 = data[i - 2];
      const prev1 = data[i - 1];
      const next1 = data[i + 1];
      const next2 = data[i + 2];

      const h = c.high ?? c.h;
      const l = c.low ?? c.l;
      if (h == null || l == null) continue;

      const isBearish =
        h > (prev2.high ?? prev2.h) &&
        h > (prev1.high ?? prev1.h) &&
        h > (next1.high ?? next1.h) &&
        h > (next2.high ?? next2.h);
      const isBullish =
        l < (prev2.low ?? prev2.l) &&
        l < (prev1.low ?? prev1.l) &&
        l < (next1.low ?? next1.l) &&
        l < (next2.low ?? next2.l);

      if (isBearish) {
        zones.push({ price: h, type: 'resistance', strength: 0.7, method: 'fractal', label: 'FR-H' });
      } else if (isBullish) {
        zones.push({ price: l, type: 'support', strength: 0.7, method: 'fractal', label: 'FR-L' });
      }
    }
    return zones;
  }

  /**
   * Moving averages sebagai dynamic S/R.
   * Menggunakan EMA sederhana (period: 20, 50, 200).
   */
  #calculateMALevels(data) {
    const zones = [];
    const closes = data.map((d) => d.close ?? d.c).filter((v) => v != null);
    if (closes.length < 20) return zones;

    const ema20 = this.#ema(closes, 20);
    const ema50 = closes.length >= 50 ? this.#ema(closes, 50) : null;
    const ema200 = closes.length >= 200 ? this.#ema(closes, 200) : null;

    if (ema20 != null) {
      zones.push({ price: ema20, type: ema20 <= closes.at(-1) ? 'support' : 'resistance', strength: 0.5, method: 'ema', label: 'EMA20' });
    }
    if (ema50 != null) {
      zones.push({ price: ema50, type: ema50 <= closes.at(-1) ? 'support' : 'resistance', strength: 0.6, method: 'ema', label: 'EMA50' });
    }
    if (ema200 != null) {
      zones.push({ price: ema200, type: ema200 <= closes.at(-1) ? 'support' : 'resistance', strength: 0.7, method: 'ema', label: 'EMA200' });
    }
    return zones;
  }

  /**
   * Exponential Moving Average.
   */
  #ema(values, period) {
    const k = 2 / (period + 1);
    let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    for (let i = period; i < values.length; i += 1) {
      prev = values[i] * k + prev * (1 - k);
    }
    return prev;
  }

  /**
   * Tambah zona dari volume profile (POC, VAH, VAL).
   */
  #addVolumeZones(volumeProfile) {
    const zones = [];
    if (typeof volumeProfile.poc === 'number') {
      zones.push({ price: volumeProfile.poc, type: 'poc', strength: 0.8, method: 'volume', label: 'POC' });
    }
    if (typeof volumeProfile.vah === 'number') {
      zones.push({ price: volumeProfile.vah, type: 'resistance', strength: 0.6, method: 'volume', label: 'VAH' });
    }
    if (typeof volumeProfile.val === 'number') {
      zones.push({ price: volumeProfile.val, type: 'support', strength: 0.6, method: 'volume', label: 'VAL' });
    }
    return zones;
  }

  /**
   * Kluster zona yang berdekatan dalam toleransi persentase.
   * Ambil rata-rata harga sebagai representasi cluster.
   */
  #clusterLevels(zones, tolerancePercent) {
    if (zones.length === 0) return [];
    const sorted = [...zones].sort((a, b) => a.price - b.price);
    const clusters = [];
    let current = { ...sorted[0], members: [sorted[0]] };

    for (let i = 1; i < sorted.length; i += 1) {
      const z = sorted[i];
      const ref = current.price;
      const tolerance = ref * (tolerancePercent / 100);
      if (Math.abs(z.price - ref) <= tolerance) {
        current.members.push(z);
        current.price = current.members.reduce((a, b) => a + b.price, 0) / current.members.length;
        current.strength = Math.max(current.strength, z.strength);
      } else {
        clusters.push(current);
        current = { ...z, members: [z] };
      }
    }
    clusters.push(current);
    return clusters.map((c) => ({
      price: Math.round(c.price * 100) / 100,
      type: c.type,
      strength: Math.min(1, c.strength + 0.1 * (c.members.length - 1)),
      method: c.method,
      label: c.label,
    }));
  }

  /**
   * Deduplicate zona dengan harga sama (toleransi 0.01%).
   */
  #deduplicate(zones) {
    const seen = new Map();
    for (const z of zones) {
      const key = Math.round(z.price * 100);
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, { ...z });
      } else {
        existing.strength = Math.max(existing.strength, z.strength);
        existing.method = existing.method === z.method ? existing.method : `${existing.method}+${z.method}`;
      }
    }
    return Array.from(seen.values()).sort((a, b) => b.strength - a.strength);
  }
}

export const srDetector = new SRDetector();
