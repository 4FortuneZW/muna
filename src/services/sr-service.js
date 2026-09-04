import { logger } from '../core/logger.js';
import { fetchBinanceKlines, fetchBinancePrice } from '../../../support-resistance-testier/src/core/data-fetcher.js';
import { SRDetector } from '../../../support-resistance-testier/src/core/sr-detector.js';
import { formatWIB } from '../../../support-resistance-testier/src/core/timezone.js';

const log = logger.scope('sr-service');

export class SRService {
  #detector;
  #engine;
  #running = false;
  #intervalMs = 30_000;
  #watchlist = [];
  #cooldownMs = 180_000;
  #lastAlertAt = new Map();
  #xauSymbol = 'XAUUSD';
  #xauDiscordChannelId = null;
  #srMinStrength = 1.5;

  constructor(engine, options = {}) {
    this.#engine = engine;
    this.#detector = new SRDetector(options.detector || {});
    this.#intervalMs = Number(options.intervalMs || 30_000);
    this.#watchlist = Array.isArray(options.watchlist) ? options.watchlist : [];
    this.#xauSymbol = String(options.xauSymbol || 'XAUUSD').toUpperCase();
    this.#xauDiscordChannelId = options.xauDiscordChannelId || null;
    this.#srMinStrength = Number(options.srMinStrength || 3);
  }

  setWatchlist(symbols = []) {
    this.#watchlist = Array.from(new Set(symbols.filter(Boolean))).slice(0, 20);
    log.info('watchlist diperbarui', { count: this.#watchlist.length, symbols: this.#watchlist });
  }

  start() {
    if (this.#running) return;
    this.#running = true;
    log.info('sr-service dimulai', { intervalMs: this.#intervalMs, watchlist: this.#watchlist });
    this.#tick();
  }

  stop() {
    this.#running = false;
    log.info('sr-service berhenti');
  }

  async #tick() {
    if (!this.#running) return;
    for (const symbol of this.#watchlist) {
      try {
        await this.#scanSymbol(symbol);
      } catch (err) {
        log.error('scan gagal', { symbol, error: err?.message, stack: err?.stack });
      }
    }
    setTimeout(() => this.#tick(), this.#intervalMs);
  }

  async #scanSymbol(symbol) {
    const interval = '5m';
    const binanceSymbol = String(symbol).toUpperCase() === 'XAUUSD' ? 'PAXGUSDT' : symbol;
    const klines = await fetchBinanceKlines(binanceSymbol, interval, 200);
    if (!Array.isArray(klines) || klines.length === 0) {
      log.warn('data klines kosong', { symbol });
      return;
    }

    const currentPrice = klines[klines.length - 1].close;
    const result = this.#detector.analyze(klines, currentPrice, symbol);

    const summary = {
      symbol,
      interval,
      price: currentPrice,
      resistance: result.resistance.slice(0, 6),
      support: result.support.slice(0, 6),
      atr: result.atr,
      at: new Date().toISOString(),
    };

    log.info('scan summary', summary);

    const nearest = this.#findNearest(result.resistance, result.support, currentPrice);
    if (!nearest) return;

    const nearestZone = [nearest.level].find((z) => z.strength >= this.#srMinStrength);
    if (!nearestZone) {
      log.debug('alert dilewati: strength tidak cukup', { symbol, strength: nearest.level.strength, min: this.#srMinStrength });
      return;
    }

    const distancePercent = Math.abs(nearestZone.price - currentPrice) / currentPrice * 100;
    if (distancePercent > 0.5) {
      log.debug('alert dilewati: terlalu jauh dari level', { symbol, distancePercent });
      return;
    }

    const now = Date.now();
    const last = this.#lastAlertAt.get(symbol) || 0;
    if (now - last >= this.#cooldownMs) {
      this.#lastAlertAt.set(symbol, now);
      this.#engine.emit('sr:touch', {
        ...summary,
        nearest: {
          resistance: result.resistance[0] ? { price: result.resistance[0].price, distancePercent: ((result.resistance[0].price - currentPrice) / currentPrice) * 100 } : null,
          support: result.support[0] ? { price: result.support[0].price, distancePercent: ((result.support[0].price - currentPrice) / currentPrice) * 100 } : null,
        },
      });
    } else {
      log.debug('alert dilewati cooldown', { symbol, remainingMs: this.#cooldownMs - (now - last) });
    }
  }

  #findNearest(resistance, support, price) {
    const nearestR = resistance.length > 0 ? resistance[0] : null;
    const nearestS = support.length > 0 ? support[0] : null;

    if (nearestR && nearestS) {
      const distR = Math.abs(nearestR.price - price);
      const distS = Math.abs(nearestS.price - price);
      return distR < distS ? { type: 'resistance', level: nearestR } : { type: 'support', level: nearestS };
    }
    if (nearestR) return { type: 'resistance', level: nearestR };
    if (nearestS) return { type: 'support', level: nearestS };
    return null;
  }

  get detector() {
    return this.#detector;
  }
}
