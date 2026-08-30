import { logger } from '../core/logger.js';
import { SignalRepository } from '../db/repositories/signal.repository.js';

const log = logger.scope('signal');

/**
 * SignalGenerator — Task 4.1 + Task 11/12 plan.md + rules tambahan:
 *   - Entry = harga saat ini / parameter
 *   - SL = level S/R terdekat berlawanan arah
 *   - TP1 = 1.618x risk, TP2 = 2.618x risk, TP3 = 3.618x risk
 *   - TP alternatif dari manipulation levels (-1.27, 0.27)
 *   - RR ratio per TP
 *   - Deviation zone (premium/discount vs Fibo 61.8%)
 *   - Balance levels (0.25, 0.35, 0.50, 0.65, 0.75) untuk outlook
 *   - Deviation watch warnings (2-2.5, 4-4.5) untuk reversal/pullback
 *   - Confidence score
 *   - Simpan ke signals + kembalikan report.
 */
export class SignalGenerator {
  #confidenceWeights = {
    fibo: 0.35,
    sr: 0.35,
    daily: 0.2,
    direction: 0.1,
  };

  generate(symbol, entry, direction, { fibo, srZones = [], dailyLevels } = {}) {
    try {
      if (!entry || !['long', 'short'].includes(direction)) {
        throw new Error('Parameter tidak valid: entry dan direction (long/short) wajib.');
      }

      const sl = this.#calculateSL(entry, direction, { fibo, srZones });
      const risk = direction === 'long' ? entry - sl : sl - entry;
      if (risk <= 0) {
        throw new Error(`SL tidak valid untuk ${direction}: SL=${sl}, Entry=${entry}`);
      }

      const tps = this.#calculateTPs(entry, sl, direction, fibo);
      const rr = this.#calculateRR(entry, sl, tps);
      const deviationZone = this.#calculateDeviationZone(entry, fibo, direction);
      const deviationWarnings = this.#calculateDeviationWarnings(entry, fibo);
      const confidence = this.#calculateConfidence({ fibo, srZones, dailyLevels, direction, deviationZone, deviationWarnings });

      const signal = {
        id: crypto.randomUUID(),
        symbol,
        direction,
        entry,
        sl,
        tp1: tps.tp1,
        tp2: tps.tp2,
        tp3: tps.tp3,
        tpAlt: tps.tpAlt ?? null,
        rr1: rr.rr1,
        rr2: rr.rr2,
        rr3: rr.rr3,
        deviationZone,
        deviationWarnings,
        confidence,
        timestamp: new Date().toISOString(),
      };

      SignalRepository.insert(signal);
      log.info('signal dijalankan', { symbol, direction, entry, sl, rr1: rr.rr1, deviationZone, confidence, deviationWarnings });
      return signal;
    } catch (err) {
      log.error('gagal generate signal', { symbol, error: err?.message ?? String(err) });
      return null;
    }
  }

  #calculateSL(entry, direction, { fibo, srZones }) {
    if (direction === 'long') {
      // SL di bawah entry: cari support terdekat
      const supports = [
        ...(fibo?.retracement ? Object.values(fibo.retracement) : []),
        ...srZones.filter((z) => z.type === 'support').map((z) => z.price),
      ]
        .filter((p) => typeof p === 'number' && p < entry)
        .sort((a, b) => b - a);
      return supports[0] ?? entry * 0.98; // fallback -2%
    }
    // short: SL di atas entry: cari resistance terdekat
    const resistances = [
      ...(fibo?.extension ? Object.values(fibo.extension) : []),
      ...srZones.filter((z) => z.type === 'resistance').map((z) => z.price),
      ...(fibo?.retracement ? Object.values(fibo.retracement) : []),
    ]
      .filter((p) => typeof p === 'number' && p > entry)
      .sort((a, b) => a - b);
    return resistances[0] ?? entry * 1.02; // fallback +2%
  }

  #calculateTPs(entry, sl, direction, fibo) {
    const risk = Math.abs(entry - sl);
    const base = {
      tp1: direction === 'long' ? entry + 1.618 * risk : entry - 1.618 * risk,
      tp2: direction === 'long' ? entry + 2.618 * risk : entry - 2.618 * risk,
      tp3: direction === 'long' ? entry + 3.618 * risk : entry - 3.618 * risk,
    };

    // Tambahkan TP alternatif dari manipulation levels bila tersedia
    let tpAlt = null;
    if (fibo?.manipulationLevels) {
      const levels = Object.entries(fibo.manipulationLevels);
      // Pilih level yang sesuai arah: untuk long, pilih level di atas entry; untuk short, di bawah entry.
      const candidates = levels
        .filter(([, p]) => typeof p === 'number')
        .map(([key, p]) => ({ key, price: p }))
        .filter(({ price }) => direction === 'long' ? price > entry : price < entry)
        .sort((a, b) => direction === 'long' ? a.price - b.price : b.price - a.price);
      if (candidates.length > 0) {
        tpAlt = { key: candidates[0].key, price: candidates[0].price };
      }
    }

    return { ...base, tpAlt };
  }

  #calculateRR(entry, sl, tps) {
    const risk = Math.abs(entry - sl);
    const rr = (tp) => Math.abs(tp - entry) / risk;
    return {
      rr1: Math.round(rr(tps.tp1) * 100) / 100,
      rr2: Math.round(rr(tps.tp2) * 100) / 100,
      rr3: Math.round(rr(tps.tp3) * 100) / 100,
    };
  }

  #calculateDeviationZone(entry, fibo, direction) {
    if (!fibo?.retracement?.level61_8) return 'neutral';
    const fibo618 = fibo.retracement.level61_8;
    // Premium = harga di atas Fibo 61.8% (mahal), Discount = di bawah (murah).
    return entry >= fibo618 ? 'premium' : 'discount';
  }

  #calculateDeviationWarnings(entry, fibo) {
    if (!fibo?.swingHigh || !fibo?.swingLow) return [];
    const range = fibo.swingHigh - fibo.swingLow;
    if (range <= 0) return [];
    const mid = fibo.swingLow + range * 0.5;
    const deviation = Math.abs(entry - mid) / range * 100;
    const warnings = [];
    // Area deviasi 2-2.5 dan 4-4.5 sering muncul tanda-tanda kuat untuk reversal/pullback
    if (deviation >= 2 && deviation <= 2.5) {
      warnings.push('deviation_2_2.5');
    }
    if (deviation >= 4 && deviation <= 4.5) {
      warnings.push('deviation_4_4.5');
    }
    return warnings;
  }

  #calculateConfidence({ fibo, srZones, dailyLevels, direction, deviationZone, deviationWarnings }) {
    let score = 0;
    if (fibo?.retracement) score += this.#confidenceWeights.fibo;
    if (srZones.length > 0) score += this.#confidenceWeights.sr;
    if (dailyLevels) score += this.#confidenceWeights.daily;
    if (deviationZone === 'discount' && direction === 'long') score += this.#confidenceWeights.direction;
    if (deviationZone === 'premium' && direction === 'short') score += this.#confidenceWeights.direction;
    // Kurangi confidence jika ada deviation warning (area reversal/pullback)
    if (deviationWarnings.length > 0) score -= 0.1;

    if (score >= 0.8) return 'high';
    if (score >= 0.5) return 'medium';
    return 'low';
  }
}

export const signalGenerator = new SignalGenerator();
