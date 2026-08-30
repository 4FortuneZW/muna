import { logger } from '../core/logger.js';

const log = logger.scope('alert-filter');

/**
 * AlertFilter — Task 11 plan.md + YokaBar scanner context:
 *   - Watchlist: BTC/Gold = Priority 1, Alts = Priority 2
 *   - Volume filter: min $50M (MVP: simplified)
 *   - Liquidity filter: min $100k
 *   - Max concurrent alerts per symbol
 *   - Categorization: primary vs secondary
 *
 *   YokaBar scanner context (untuk integrasi ke alert/signal nanti):
 *   - RVOL = Volume / SMA(Volume, 20)
 *   - ER(5) = directional efficiency
 *   - CLV = close location value
 *   - Sweep size = |level - wick_extreme| / ATR(14)
 *   - Location score: PDH/PDL/VAH/VAL = +3, weekly liquidity = +2, POC/middle = -3
 *   - Signal only if location score > 0 AND total score >= 7
 */
export class AlertFilter {
  #primarySymbols;
  #maxConcurrent;
  #activeAlerts = new Map();
  #watchlist = new Set();
  #minVolume;
  #minLiquidity;

  constructor({ primarySymbols = ['BTCUSDT', 'XAUUSD', 'ETHUSDT'], maxConcurrent = 5, minVolume = 50_000_000, minLiquidity = 100_000, watchlist = [] } = {}) {
    this.#primarySymbols = new Set(primarySymbols.map((s) => s.toUpperCase()));
    this.#maxConcurrent = maxConcurrent;
    this.#minVolume = minVolume;
    this.#minLiquidity = minLiquidity;
    if (watchlist) watchlist.forEach((s) => this.#watchlist.add(s.toUpperCase()));
  }

  /**
   * Cek apakah alert boleh diproses.
   * @returns {{ allowed: boolean, priority: 1|2, reason: string }}
   */
  check(symbol, { volume = 0, liquidity = 0 } = {}) {
    const upper = symbol.toUpperCase();
    const isPrimary = this.#primarySymbols.has(upper);
    const inWatchlist = this.#watchlist.has(upper) || this.#primarySymbols.has(upper);

    if (!inWatchlist) {
      return { allowed: false, priority: null, reason: 'not_in_watchlist' };
    }

    if (volume < this.#minVolume && !isPrimary) {
      return { allowed: false, priority: null, reason: 'volume_too_low' };
    }

    if (liquidity < this.#minLiquidity && !isPrimary) {
      return { allowed: false, priority: null, reason: 'liquidity_too_low' };
    }

    const activeCount = this.#activeAlerts.get(upper) ?? 0;
    if (activeCount >= this.#maxConcurrent) {
      return { allowed: false, priority: null, reason: 'max_concurrent_reached' };
    }

    const priority = isPrimary ? 1 : 2;
    return {
      allowed: true,
      priority,
      reason: isPrimary ? 'primary_symbol' : 'secondary_symbol',
    };
  }

  /**
   * Tandai alert aktif untuk symbol.
   */
  acquire(symbol) {
    const upper = symbol.toUpperCase();
    const current = this.#activeAlerts.get(upper) ?? 0;
    this.#activeAlerts.set(upper, current + 1);
    log.debug('alert acquired', { symbol: upper, active: current + 1 });
  }

  /**
   * Lepaskan slot alert untuk symbol.
   */
  release(symbol) {
    const upper = symbol.toUpperCase();
    const current = this.#activeAlerts.get(upper) ?? 0;
    const next = Math.max(0, current - 1);
    if (next === 0) {
      this.#activeAlerts.delete(upper);
    } else {
      this.#activeAlerts.set(upper, next);
    }
    log.debug('alert released', { symbol: upper, active: next });
  }

  get activeCount() {
    return Object.fromEntries(
      Array.from(this.#activeAlerts.entries()).map(([k, v]) => [k, v])
    );
  }
}

/**
 * YokaBarScanner — komponen scanner berbasis reaksi level (M5 context).
 *
 * Komponen:
 * - RVOL (Relative Volume)
 * - ER(5) (Efficiency Ratio)
 * - CLV (Close Location Value)
 * - Sweep size
 * - Location score
 * - Total score
 *
 * Usage: dipakai di dalam alert pipeline untuk scoring sebelum generate signal.
 */
export class YokaBarScanner {
  #rvolThreshold = 1.5;
  #erThreshold = 0.45;
  #clvThreshold = 0.7;
  #sweepMinATR = 0.10;
  #locationProximityATR = 0.25;
  #pocExclusionATR = 0.30;

  /**
   * Hitung RVOL = Volume(0) / SMA(Volume, 20)
   */
  calculateRVOL(volumes, period = 20) {
    if (!Array.isArray(volumes) || volumes.length < period) return 0;
    const current = volumes[volumes.length - 1];
    const slice = volumes.slice(-period);
    const sma = slice.reduce((a, b) => a + b, 0) / slice.length;
    return sma > 0 ? current / sma : 0;
  }

  /**
   * Hitung ER(5) = ABS(Close(0) - Close(5)) / SUM(ABS(Close(i) - Close(i+1)), i=0..4)
   */
  calculateER(closes, period = 5) {
    if (!Array.isArray(closes) || closes.length < period + 1) return 0;
    const end = closes.length - 1;
    const start = end - period;
    const netChange = Math.abs(closes[end] - closes[start]);
    let sumChanges = 0;
    for (let i = start; i < end; i += 1) {
      sumChanges += Math.abs(closes[i] - closes[i + 1]);
    }
    return sumChanges > 0 ? netChange / sumChanges : 0;
  }

  /**
   * Hitung CLV (Close Location Value).
   * @param {'bull'|'bear'} [bias] - 'bull' untuk (Close-Low)/(High-Low), 'bear' untuk (High-Close)/(High-Low)
   */
  calculateCLV(high, low, close, bias = 'bull') {
    const range = high - low;
    if (range <= 0) return 0;
    if (bias === 'bear') {
      return (high - close) / range;
    }
    return (close - low) / range;
  }

  /**
   * Hitung sweep size = |level - wick_extreme| / ATR(14)
   */
  calculateSweep(level, wickExtreme, atr) {
    if (atr <= 0) return 0;
    return Math.abs(level - wickExtreme) / atr;
  }

  /**
   * Hitung location score untuk scanning.
   * @param {object} context - { nearPDL, nearPDH, nearVAH, nearVAL, nearPOC, inMiddle }
   */
  calculateLocationScore(context = {}) {
    let score = 0;
    if (context.nearPDL || context.nearPDH) score += 3;
    if (context.nearVAH || context.nearVAL) score += 3;
    if (context.nearWeeklyLiquidity) score += 2;
    if (context.nearRangeExtreme) score += 2;
    if (context.nearPOC || context.inMiddle) score -= 3;
    return score;
  }

  /**
   * Score-based scanner untuk ranking kandidat M5.
   * @param {object} params
   * @returns {{ score: number, passed: boolean, components: object }}
   */
  scoreCandidate({ rvol, er, clv, sweep, locationScore, reclaimBars = 3 }) {
    let score = 0;
    const components = { locationScore, rvol, er, clv, sweep, reclaimBars };

    // Location score
    score += Math.max(0, locationScore);

    // Sweep/reclaim score
    if (sweep >= this.#sweepMinATR) score += 2;
    if (reclaimBars <= 2) score += 2;
    else if (reclaimBars === 3) score += 1;

    // Participation score
    if (rvol >= 2.0) score += 3;
    else if (rvol >= 1.5) score += 2;
    else if (rvol >= 1.3) score += 1;

    // Bar quality score
    if (clv >= 0.75) score += 2;
    else if (clv >= 0.6) score += 1;

    // Directional efficiency
    if (er >= 0.6) score += 2;
    else if (er >= 0.45) score += 1;

    components.totalScore = score;
    components.passed = locationScore > 0 && score >= 7;

    return components;
  }

  /**
   * Cek apakah harga di lokasi yang valid untuk scanning.
   * Rule: distance_to_key_level <= 0.25 * ATR AND distance_to_POC >= 0.30 * ATR
   */
  isValidLocation(price, keyLevel, pocLevel, atr) {
    if (atr <= 0) return false;
    const distToKey = Math.abs(price - keyLevel);
    const distToPOC = Math.abs(price - pocLevel);
    return distToKey <= this.#locationProximityATR * atr && distToPOC >= this.#pocExclusionATR * atr;
  }
}

export const alertFilter = new AlertFilter();
export const yokaBarScanner = new YokaBarScanner();
