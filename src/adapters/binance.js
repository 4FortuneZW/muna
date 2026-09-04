import { logger } from '../core/logger.js';

const log = logger.scope('binance');

/**
 * Adapter untuk mengambil data pasar dari Binance REST API.
 *
 * - `fetchKlines`: mengambil data candle OHLCV.
 * - `fetchTickerPrice`: mengambil harga terbaru.
 * - `fetch24hTicker`: mengambil statistik 24 jam.
 *
 * Semua request menggunakan timeout yang dapat dikonfigurasi.
 */

const DEFAULT_API_URL = 'https://api.binance.com/api/v3';
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_USER_AGENT = 'Mozilla/5.0';

export class BinanceAdapter {
  #apiUrl;
  #timeoutMs;
  #userAgent;

  constructor(options = {}) {
    this.#apiUrl = options.apiUrl || process.env.BINANCE_API_URL || DEFAULT_API_URL;
    this.#timeoutMs = Number(options.timeoutMs || process.env.BINANCE_REQUEST_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
    this.#userAgent = options.userAgent || DEFAULT_USER_AGENT;
  }

  #buildUrl(path) {
    const base = this.#apiUrl.replace(/\/$/, '');
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${base}${cleanPath}`;
  }

  async #request(path) {
    const url = this.#buildUrl(path);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.#timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': this.#userAgent,
          'Accept': 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text();
        const err = new Error(`Binance ${response.status}: ${text}`);
        err.statusCode = response.status;
        err.body = text;
        throw err;
      }

      return await response.text();
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error(`Binance request timeout after ${this.#timeoutMs}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  async #getJson(path) {
    const body = await this.#request(path);
    if (!body) return [];
    try {
      return JSON.parse(body);
    } catch (err) {
      log.error('parse binance json gagal', { path, error: err?.message });
      return [];
    }
  }

  async fetchKlines({ symbol, interval = '5m', limit = 100 } = {}) {
    if (!symbol) throw new Error('symbol wajib diisi untuk fetch klines');
    const params = new URLSearchParams({ symbol, interval, limit: String(limit) });
    const raw = await this.#getJson(`/klines?${params.toString()}`);
    if (!Array.isArray(raw)) return [];

    return raw.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
    }));
  }

  async fetchTickerPrice({ symbol } = {}) {
    if (!symbol) throw new Error('symbol wajib diisi untuk fetch ticker price');
    const params = new URLSearchParams({ symbol });
    const data = await this.#getJson(`/ticker/price?${params.toString()}`);
    if (!data || !data.price) return null;
    return {
      symbol: data.symbol,
      price: Number(data.price),
      time: new Date().toISOString(),
    };
  }

  async fetch24hTicker({ symbol } = {}) {
    if (!symbol) throw new Error('symbol wajib diisi untuk fetch 24h ticker');
    const params = new URLSearchParams({ symbol });
    const data = await this.#getJson(`/ticker/24hr?${params.toString()}`);
    if (!data || !data.symbol) return null;
    return {
      symbol: data.symbol,
      priceChange: Number(data.priceChange),
      priceChangePercent: Number(data.priceChangePercent),
      highPrice: Number(data.highPrice),
      lowPrice: Number(data.lowPrice),
      volume: Number(data.volume),
      quoteVolume: Number(data.quoteVolume),
    };
  }
}
