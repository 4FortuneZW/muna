import { logger } from '../core/logger.js';
import { detectSwings } from './swing.js';
import { calcPivotLevels } from './pivot.js';
import { calcVolumeProfile } from './volume.js';
import { buildZones } from './zones.js';
import { findNearestLevels, checkProximity } from './trigger.js';
import { distanceToPips } from './pip.js';
import { BinanceAdapter } from '../adapters/binance.js';
import { fetchXauPrice } from '../adapters/xau.js';

const log = logger.scope('scanner');

export class Scanner {
  #binance;
  #intervalMs;
  #cooldownMs = 180_000;
  #lastAlertAt = new Map();
  #watchlist = [];
  #running = false;
  #engine;
  #lastMovementPrice = new Map();
  #lastMovementCandles = new Map();
  #movementCandleThreshold = 5;
  #xauEnabled = false;
  #xauSymbol = 'XAUUSD';
  #xauDiscordChannelId = null;
  #srMinStrength = 3;

  constructor(engine, options = {}) {
    this.#engine = engine;
    this.#binance = new BinanceAdapter(options.binance || {});
    this.#intervalMs = Number(options.intervalMs || process.env.SR_SCAN_INTERVAL_MS || 30_000);
    this.#cooldownMs = Number(options.cooldownMs || process.env.SR_COOLDOWN_MS || 180_000);
    this.#xauEnabled = Boolean(options.xauTesting || process.env.SR_XAU_TESTING === 'true');
    this.#xauSymbol = String(options.xauSymbol || process.env.SR_XAU_SYMBOL || 'XAUUSD').toUpperCase();
    this.#xauDiscordChannelId = options.xauDiscordChannelId || process.env.SR_XAU_DISCORD_CHANNEL_ID || null;
    this.#srMinStrength = Number(options.srMinStrength || process.env.SR_MIN_STRENGTH || 3);
  }

  /**
   * Set watchlist simbol yang akan dipantau.
   * - Menghindari duplikasi.
   * - Menambahkan XAUUSD otomatis jika mode testing XAU aktif.
   * - Membatasi maksimal 20 simbol agar beban scanning tetap terkontrol.
   */
  setWatchlist(symbols = []) {
    const base = Array.from(new Set(symbols.filter(Boolean)));
    const withoutXau = base.filter((s) => !String(s).toUpperCase().startsWith('XAU'));
    const watchlist = this.#xauEnabled ? [...withoutXau, this.#xauSymbol] : withoutXau;
    this.#watchlist = watchlist.slice(0, 20);
    log.info('watchlist diperbarui', { count: this.#watchlist.length, symbols: this.#watchlist, xauEnabled: this.#xauEnabled, xauSymbol: this.#xauSymbol });
  }

  /**
   * Mulai scanning secara berkala sesuai `intervalMs`.
   * Jika scanner sudah berjalan, panggilan ini diabaikan.
   */
  start() {
    if (this.#running) return;
    this.#running = true;
    log.info('scanner dimulai', { intervalMs: this.#intervalMs, watchlist: this.#watchlist });
    this.#tick();
  }

  /**
   * Hentikan scanner. Tick berikutnya tidak akan dijadwalkan.
   */
  stop() {
    this.#running = false;
    log.info('scanner berhenti');
  }

  /**
   * Loop internal scanner:
   * - Iterasi setiap simbol di watchlist.
   * - Panggil `#scanSymbol` untuk setiap simbol.
   * - Jadwalkan tick berikutnya setelah `intervalMs`.
   */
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

  /**
   * Scan satu simbol:
   * 1. Ambil data klines dan harga terbaru.
   * 2. Hitung swing, pivot, volume profile, dan gabungkan jadi zona S/R.
   * 3. Cek apakah harga berada dalam radius trigger.
   * 4. Jika iya dan cooldown terjaga, emit `sr:touch`.
   * 5. Selalu cek juga alert pergerakan XAU bila aktif.
   */
  async #scanSymbol(symbol) {
    const [klines, ticker] = await Promise.all([
      this.#fetchKlines(symbol),
      this.#fetchTicker(symbol),
    ]);

    if (!Array.isArray(klines) || klines.length === 0) {
      log.warn('data klines kosong', { symbol });
      return;
    }

    const price = ticker?.price;
    if (!Number.isFinite(price)) {
      log.warn('harga ticker tidak valid', { symbol });
      return;
    }

    const swings = detectSwings(klines, { atrPeriod: 14, atrMinMultiplier: 1.5 });
    const pivots = calcPivotLevels(klines, 'daily');
    const volumeLevels = calcVolumeProfile(klines, 12);
    const zones = buildZones({ swings, pivots, volumeLevels, tolerancePercent: 0.35 });

    const nearest = findNearestLevels({ price, zones });
    const proximity = checkProximity({ price, zones, thresholdPercent: 0.5 });

    const summary = {
      symbol,
      interval: '5m',
      price,
      zones: zones.slice(0, 6),
      nearest,
      proximity,
      at: new Date().toISOString(),
    };

    log.info('scan summary', summary);

    if (proximity.triggered) {
      const nearestZone = zones.find((z) => Math.abs(z.price - price) / price * 100 <= 0.5);
      const strengthOk = nearestZone && nearestZone.strength >= this.#srMinStrength;
      if (!strengthOk) {
        log.debug('alert dilewati: strength tidak cukup', { symbol, strength: nearestZone?.strength, min: this.#srMinStrength });
        this.#checkMovementAlert(symbol, price, klines, summary);
        return;
      }

      const now = Date.now();
      const last = this.#lastAlertAt.get(symbol) || 0;
      if (now - last >= this.#cooldownMs) {
        this.#lastAlertAt.set(symbol, now);
        this.#engine.emit('sr:touch', summary);
      } else {
        log.debug('alert dilewati cooldown', { symbol, remainingMs: this.#cooldownMs - (now - last) });
      }
    }

    this.#checkMovementAlert(symbol, price, klines, summary);
  }

  /**
   * Ambil klines dari Binance.
   * Untuk XAUUSD, mapper ke PAXGUSDT terlebih dahulu.
   * Jika Binance gagal, fallback ke data dummy untuk testing.
   */
  async #fetchKlines(symbol) {
    if (this.#xauEnabled && String(symbol).toUpperCase() === this.#xauSymbol) {
      const binanceSymbol = 'PAXGUSDT';
      const klines = await this.#binance.fetchKlines({ symbol: binanceSymbol, interval: '5m', limit: 100 }).catch((err) => {
        log.warn('fetch klines XAU dari Binance gagal, pakai dummy', { error: err?.message });
        return null;
      });
      if (Array.isArray(klines) && klines.length > 0) {
        return klines;
      }
      return this.#generateDummyXauKlines();
    }
    return this.#binance.fetchKlines({ symbol, interval: '5m', limit: 100 });
  }

  /**
   * Ambil harga ticker terbaru dari Binance.
   * Untuk XAUUSD, mapper ke PAXGUSDT terlebih dahulu.
   * Jika Binance gagal, fallback ke `fetchXauPrice()` dari adapter XAU.
   */
  async #fetchTicker(symbol) {
    if (this.#xauEnabled && String(symbol).toUpperCase() === this.#xauSymbol) {
      const binanceSymbol = 'PAXGUSDT';
      const ticker = await this.#binance.fetchTickerPrice({ symbol: binanceSymbol }).catch((err) => {
        log.warn('fetch ticker XAU dari Binance gagal, pakai dummy', { error: err?.message });
        return null;
      });
      if (ticker?.price) {
        return { symbol: 'XAUUSD', price: ticker.price, time: new Date().toISOString(), source: 'binance-paxg' };
      }
      return fetchXauPrice();
    }
    return this.#binance.fetchTickerPrice({ symbol });
  }

  /**
   * Buat data klines dummy untuk XAUUSD ketika Binance tidak bisa diakses.
   * Digunakan khusus untuk testing/development, bukan data pasar nyata.
   */
  #generateDummyXauKlines() {
    const now = Math.floor(Date.now() / 1000);
    const interval = 300;
    const basePrice = 2650;
    const klines = [];
    let price = basePrice;

    for (let i = 100; i >= 0; i--) {
      const time = now - i * interval;
      const change = (Math.random() - 0.5) * price * 0.005;
      const open = price;
      const close = price + change;
      const high = Math.max(open, close) + Math.random() * price * 0.002;
      const low = Math.min(open, close) - Math.random() * price * 0.002;
      klines.push({ time, open, high, low, close, volume: Math.random() * 1000 });
      price = close;
    }

    return klines;
  }

  /**
   * Alert pergerakan khusus XAU:
   * - Aktif hanya jika `xauEnabled` true dan simbol saat ini adalah XAUUSD.
   * - Trigger berbasis pip (>= 50 pip) atau jumlah candle berturut-turut (>= 5).
   * - Setelah trigger, harga terakhir dan counter candle direset.
   * - Hasil alert dikemit sebagai event `sr:movement`.
   */
  #checkMovementAlert(symbol, price, klines, summary) {
    if (!this.#xauEnabled) {
      return;
    }

    const upper = String(symbol).toUpperCase();
    if (upper !== this.#xauSymbol) {
      return;
    }

    const lastPrice = this.#lastMovementPrice.get(symbol);
    const lastCandleCount = this.#lastMovementCandles.get(symbol) || 0;
    const currentCandleCount = lastCandleCount + 1;

    this.#lastMovementCandles.set(symbol, currentCandleCount);

    const movementPips = lastPrice != null ? distanceToPips({ symbol, price, level: lastPrice }) : 0;
    const candleTriggered = currentCandleCount >= this.#movementCandleThreshold && lastPrice != null;
    const pipTriggered = movementPips >= 50;

    if (pipTriggered || candleTriggered) {
      const now = Date.now();
      const lastTouch = this.#lastAlertAt.get(symbol) || 0;
      if (now - lastTouch >= this.#cooldownMs) {
        this.#lastAlertAt.set(symbol, now);
        this.#lastMovementPrice.set(symbol, price);
        this.#lastMovementCandles.set(symbol, 0);

        const movementSummary = {
          ...summary,
          movementPips,
          movementCandles: currentCandleCount,
          trigger: pipTriggered ? 'PIP' : 'CANDLE',
          xauDiscordChannelId: this.#xauDiscordChannelId,
        };

        log.info('movement alert', movementSummary);
        this.#engine.emit('sr:movement', movementSummary);
      }
    } else if (lastPrice == null) {
      this.#lastMovementPrice.set(symbol, price);
    }
  }
}
