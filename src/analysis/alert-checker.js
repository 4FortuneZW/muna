import { logger } from '../core/logger.js';

const log = logger.scope('alert-checker');

/**
 * AlertChecker — Task 3.4 plan.md:
 *   Cek apakah harga menyentuh level Fibo/S/R dan beri prioritas alert.
 *   Flowchart Task 9: price -> cross Fibo? -> confluence S/R? -> info/signal -> cooldown.
 *
 *   Cooldown: 15 menit per (symbol + level).
 *   Prioritas: 'signal' (ada confluence S/R), 'info' (hanya Fibo), null (tidak triggered).
 */
export class AlertChecker {
  #cooldowns = new Map();
  #cooldownMs;
  #tolerancePercent;

  constructor({ cooldownMs = 15 * 60_000, tolerancePercent = 0.5 } = {}) {
    this.#cooldownMs = cooldownMs;
    this.#tolerancePercent = tolerancePercent;
  }

  /**
   * Cek kondisi alert.
   * @param {string} symbol
   * @param {number} price - harga saat ini
   * @param {object} [fibo] - { retracement: { level23_6, level38_2, level50, level61_8, level78_6 } }
   * @param {Array} [srZones] - [{ price, type, strength, method }]
   * @param {object} [dailyLevels] - { pdl, pdh, tdo } untuk konteks arah
   * @returns {{ triggered: boolean, priority: 'signal'|'info'|null, level: number|null, reason: string, direction?: 'long'|'short' }|null}
   */
  check(symbol, price, { fibo, srZones = [], dailyLevels } = {}) {
    if (!fibo?.retracement || typeof price !== 'number') return null;

    const hit = this.#findNearestLevel(price, fibo.retracement);
    if (!hit) return null;

    const cooldownKey = `${symbol}:${hit.level.toFixed(2)}`;
    if (this.#isCoolingDown(cooldownKey)) {
      log.debug('alert dalam cooldown', { symbol, level: hit.level });
      return null;
    }

    const tolerance = hit.level * (this.#tolerancePercent / 100);
    const confluence = srZones.find((z) => Math.abs(z.price - hit.level) <= tolerance);
    const direction = this.#inferDirection(price, hit.level, dailyLevels);

    const priority = confluence ? 'signal' : 'info';
    const reason = confluence
      ? `Fibo ${hit.key} + ${confluence.method} ${confluence.type} confluence`
      : `Harga mendekati Fibo ${hit.key}`;

    this.#setCooldown(cooldownKey);
    log.info('alert triggered', { symbol, price, level: hit.level, priority, direction, reason });

    return {
      triggered: true,
      priority,
      level: hit.level,
      reason,
      direction,
      fiboKey: hit.key,
      confluence,
    };
  }

  #findNearestLevel(price, retracement) {
    let best = null;
    let bestDist = Infinity;
    for (const [key, level] of Object.entries(retracement)) {
      if (typeof level !== 'number') continue;
      const dist = Math.abs(price - level);
      const tolerance = level * (this.#tolerancePercent / 100);
      if (dist <= tolerance && dist < bestDist) {
        bestDist = dist;
        best = { key, level, dist };
      }
    }
    return best;
  }

  #inferDirection(price, level, dailyLevels) {
    if (!dailyLevels) return price >= level ? 'long' : 'short';
    const tdo = dailyLevels.tdo;
    if (typeof tdo === 'number') {
      if (price > tdo && price >= level) return 'long';
      if (price < tdo && price <= level) return 'short';
    }
    return price >= level ? 'long' : 'short';
  }

  #isCoolingDown(key) {
    const until = this.#cooldowns.get(key);
    if (!until) return false;
    if (Date.now() >= until) {
      this.#cooldowns.delete(key);
      return false;
    }
    return true;
  }

  #setCooldown(key) {
    this.#cooldowns.set(key, Date.now() + this.#cooldownMs);
  }
}

export const alertChecker = new AlertChecker();
