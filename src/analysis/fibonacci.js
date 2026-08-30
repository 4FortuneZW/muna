import { logger } from '../core/logger.js';
import { FiboRepository } from '../db/repositories/fibo.repository.js';

const log = logger.scope('fibonacci');

/**
 * FiboCalculator — Task 7 plan.md + rules tambahan:
 *   Data -> ZigZag (deviation 5%) -> swing highs/lows
 *        -> ATR filter (>1.5x ATR valid, sisanya noise)
 *        -> retracement 23.6%..78.6%
 *        -> balance/outlook levels 0.25, 0.35, 0.50, 0.65, 0.75
 *        -> manipulation TP levels -1.27 dan 0.27
 *        -> extended TP levels 1.618 dan 2.618
 *        -> deviation watch: 2-2.5 dan 4-4.5
 *        -> simpan fibo_levels + kembalikan level terkini.
 */
// Key eksplisit untuk menghindari floating-point pada nama kolom
// (mis. 0.618*100 = 61.800000000000004 => nama key jadi salah).
export const RETRACEMENT_LEVELS = [
  { ratio: 0.236, key: 'level23_6' },
  { ratio: 0.382, key: 'level38_2' },
  { ratio: 0.5, key: 'level50' },
  { ratio: 0.618, key: 'level61_8' },
  { ratio: 0.786, key: 'level78_6' },
];
export const BALANCE_LEVELS = [
  { ratio: 0.25, key: 'balance25' },
  { ratio: 0.35, key: 'balance35' },
  { ratio: 0.5, key: 'balance50' },
  { ratio: 0.65, key: 'balance65' },
  { ratio: 0.75, key: 'balance75' },
];
export const MANIPULATION_LEVELS = [
  { ratio: -1.27, key: 'manipulationNeg127' },
  { ratio: 0.27, key: 'manipulation027' },
];
export const EXTENSION_LEVELS = [
  { ratio: 1.618, key: 'level161_8' },
  { ratio: 2.618, key: 'level261_8' },
  { ratio: 3.618, key: 'level361_8' },
];
// Deviation watch areas (dalam persentase harga dari level Fibo)
export const DEVIATION_WATCH = [
  { min: 2, max: 2.5, label: 'deviation_2_2.5' },
  { min: 4, max: 4.5, label: 'deviation_4_4.5' },
];

export class FiboCalculator {
  #atrPeriod;
  #atrMultiplier;
  #deviationPercent;

  constructor({ atrPeriod = 14, atrMultiplier = 1.5, deviationPercent = 5 } = {}) {
    this.#atrPeriod = atrPeriod;
    this.#atrMultiplier = atrMultiplier;
    this.#deviationPercent = deviationPercent;
  }

  /**
   * ATR (Average True Range) pada index tertentu.
   * TR = max(high-low, |high-prevClose|, |low-prevClose|)
   */
  calculateATR(data, index = data.length - 1, period = this.#atrPeriod) {
    if (!Array.isArray(data) || data.length < 2) return 0;
    const start = Math.max(1, index - period + 1);
    const end = Math.min(index, data.length - 1);
    let sum = 0;
    let count = 0;
    for (let i = start; i <= end; i += 1) {
      const c = data[i];
      const prev = data[i - 1];
      const prevClose = prev.close ?? prev.c ?? prev.price ?? prev.open;
      const high = c.high ?? c.h;
      const low = c.low ?? c.l;
      const close = c.close ?? c.c;
      if (high == null || low == null || close == null) continue;
      const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
      sum += tr;
      count += 1;
    }
    return count > 0 ? sum / count : 0;
  }

  /**
   * ZigZag sederhana: tandai swing high/low bila pergerakan berlawanan
   * melebihi deviationPercent dari extreme terakhir.
   * Return: [{ index, price, type: 'high'|'low' }]
   */
  calculateSwingPoints(data, deviationPercent = this.#deviationPercent) {
    if (!Array.isArray(data) || data.length < 3) return [];
    const price = (d) => d.close ?? d.c ?? d.price ?? d.open;
    const high = (d) => d.high ?? d.h ?? price(d);
    const low = (d) => d.low ?? d.l ?? price(d);

    const swings = [];
    let trend = null; // 'up' | 'down'
    let lastExtremeIdx = 0;
    let lastExtreme = high(data[0]);

    for (let i = 1; i < data.length; i += 1) {
      const h = high(data[i]);
      const l = low(data[i]);

      if (trend !== 'down') {
        // sedang naik: track high tertinggi
        if (h >= lastExtreme) {
          lastExtreme = h;
          lastExtremeIdx = i;
        } else if (lastExtreme > 0 && ((lastExtreme - l) / lastExtreme) * 100 >= deviationPercent) {
          // reversal turun melewati deviation -> swing high terkunci
          swings.push({ index: lastExtremeIdx, price: lastExtreme, type: 'high' });
          trend = 'down';
          lastExtreme = l;
          lastExtremeIdx = i;
        }
      }
      if (trend === 'down') {
        // sedang turun: track low terendah
        if (l <= lastExtreme) {
          lastExtreme = l;
          lastExtremeIdx = i;
        } else if (lastExtreme > 0 && ((h - lastExtreme) / lastExtreme) * 100 >= deviationPercent) {
          // reversal naik -> swing low terkunci
          swings.push({ index: lastExtremeIdx, price: lastExtreme, type: 'low' });
          trend = 'up';
          lastExtreme = h;
          lastExtremeIdx = i;
        }
      }
    }
    return swings;
  }

  /**
   * Filter noise: swing valid bila |delta| swing >= atrMultiplier * ATR.
   * Sesuai flowchart Task 7: >1.5x ATR -> valid, sisanya dibuang sebagai noise.
   */
  filterNoise(swings, data, { atrPeriod = this.#atrPeriod, multiplier = this.#atrMultiplier } = {}) {
    const valid = [];
    for (let i = 0; i < swings.length; i += 1) {
      const s = swings[i];
      const prev = valid[valid.length - 1];
      const ref = prev ?? { price: data[0]?.close ?? data[0]?.c ?? s.price };
      const delta = Math.abs(s.price - ref.price);
      const atr = this.calculateATR(data, s.index, atrPeriod);
      if (atr > 0 && delta >= multiplier * atr) {
        valid.push(s);
      } else if (atr === 0 && delta > 0) {
        // data tidak cukup untuk ATR: terima swing (fallback aman)
        valid.push(s);
      }
      // selain itu: dianggap noise, dilewati
    }
    return valid;
  }

  /**
   * Retracement levels dari swingHigh/swingLow.
   * 0% = swingHigh, 100% = swingLow (asumsi swing naik: low -> high).
   */
  calculateRetracement(high, low) {
    const range = high - low;
    if (range <= 0) return null;
    const levels = {};
    for (const { ratio, key } of RETRACEMENT_LEVELS) {
      levels[key] = high - ratio * range;
    }
    return levels;
  }

  /**
   * Extension levels dari swingHigh/swingLow (arah swing naik).
   */
  calculateExtension(high, low) {
    const range = high - low;
    if (range <= 0) return null;
    const levels = {};
    for (const { ratio, key } of EXTENSION_LEVELS) {
      levels[key] = high + (ratio - 1) * range;
    }
    return levels;
  }

  /**
   * Balance/outlook levels: area keseimbangan harga.
   * Rumus: high - ratio * range (retracement-style).
   */
  calculateBalanceLevels(high, low) {
    const range = high - low;
    if (range <= 0) return null;
    const levels = {};
    for (const { ratio, key } of BALANCE_LEVELS) {
      levels[key] = high - ratio * range;
    }
    return levels;
  }

  /**
   * Manipulation TP levels: area manipulasi untuk target TP.
   * Rumus: high + ratio * range (extension-style, termasuk negatif).
   */
  calculateManipulationLevels(high, low) {
    const range = high - low;
    if (range <= 0) return null;
    const levels = {};
    for (const { ratio, key } of MANIPULATION_LEVELS) {
      levels[key] = high + (ratio - 1) * range;
    }
    return levels;
  }

  /**
   * Deviation watch: cek apakah harga saat ini berada di area deviasi kuat
   * yang sering menandakan reversal/pullback.
   * Return: array of watch labels yang aktif.
   */
  checkDeviationWatch(price, swingHigh, swingLow) {
    if (!swingHigh || !swingLow) return [];
    const range = swingHigh - swingLow;
    if (range <= 0) return [];
    const mid = swingLow + range * 0.5;
    const deviation = Math.abs(price - mid) / range * 100;
    const active = [];
    for (const watch of DEVIATION_WATCH) {
      if (deviation >= watch.min && deviation <= watch.max) {
        active.push(watch.label);
      }
    }
    return active;
  }

  /**
   * Ambil swing pair terakhir (low sebelum high untuk swing naik,
   * atau high sebelum low untuk swing turun).
   */
  #latestSwingPair(swings) {
    if (swings.length < 2) return null;
    const last = swings[swings.length - 1];
    const prev = swings[swings.length - 2];
    if (last.type === 'high' && prev.type === 'low') {
      return { swingLow: prev.price, swingHigh: last.price };
    }
    if (last.type === 'low' && prev.type === 'high') {
      return { swingHigh: prev.price, swingLow: last.price };
    }
    return null;
  }

  /**
   * Hitung Fibo penuh dari buffer data candle, simpan ke DB, return hasil.
   * Data item: { open, high, low, close } atau singkatan o/h/l/c.
   */
  calculate(symbol, data, { persist = true } = {}) {
    try {
      const swings = this.calculateSwingPoints(data);
      const valid = this.filterNoise(swings, data);
      const pair = this.#latestSwingPair(valid);
      if (!pair) {
        log.debug('swing pair belum cukup', { symbol, swings: valid.length });
        return null;
      }

      const { swingHigh, swingLow } = pair;
      const retracement = this.calculateRetracement(swingHigh, swingLow);
      const extension = this.calculateExtension(swingHigh, swingLow);
      const balanceLevels = this.calculateBalanceLevels(swingHigh, swingLow);
      const manipulationLevels = this.calculateManipulationLevels(swingHigh, swingLow);

      const result = {
        symbol,
        swingHigh,
        swingLow,
        retracement,
        extension,
        balanceLevels,
        manipulationLevels,
        calculatedAt: new Date().toISOString(),
      };

      if (persist) {
        FiboRepository.upsert({
          symbol,
          swingHigh,
          swingLow,
          level23_6: retracement.level23_6,
          level38_2: retracement.level38_2,
          level50: retracement.level50,
          level61_8: retracement.level61_8,
          level78_6: retracement.level78_6,
          calculatedAt: result.calculatedAt,
        });
        log.info('fibo diperbarui', {
          symbol,
          swingHigh,
          swingLow,
          level50: retracement.level50,
          level61_8: retracement.level61_8,
          balanceLevels,
          manipulationLevels,
        });
      }
      return result;
    } catch (err) {
      log.error('gagal hitung fibo', { symbol, error: err?.message ?? String(err) });
      return null;
    }
  }
}

export const fiboCalculator = new FiboCalculator();
