import { logger } from '../core/logger.js';
import { DailyLevelsRepository } from '../db/repositories/daily-levels.repository.js';

const log = logger.scope('daily-levels');

export class DailyLevelsCalculator {
  async calculate(symbol) {
    try {
      const ohlc = await this.#fetchDailyOHLC(symbol);
      if (!ohlc) return null;

      const date = new Date(ohlc.openTime).toISOString().slice(0, 10);
      const levels = this.#computeLevels(ohlc);
      DailyLevelsRepository.upsert({
        symbol,
        date,
        ...levels,
      });
      log.info('daily levels diperbarui', { symbol, date, levels });
      return { symbol, date, ...levels };
    } catch (err) {
      log.error('gagal hitung daily levels', { symbol, error: err?.message ?? String(err) });
      return null;
    }
  }

  async #fetchDailyOHLC(symbol) {
    const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1d&limit=7`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Binance API error: ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const today = rows[rows.length - 1];
    const yesterday = rows[rows.length - 2];
    const weekRows = rows.slice(-7);
    const mondayRows = weekRows.filter((r) => new Date(r[0]).getUTCDay() === 1);
    const monday = mondayRows[mondayRows.length - 1] ?? weekRows[0];

    return {
      openTime: Number(today[0]),
      open: Number(today[1]),
      high: Number(today[2]),
      low: Number(today[3]),
      close: Number(today[4]),
      prevClose: Number(yesterday[4]),
      prevLow: Number(yesterday[3]),
      prevHigh: Number(yesterday[2]),
      weekLow: Math.min(...weekRows.map((r) => Number(r[3]))),
      weekHigh: Math.max(...weekRows.map((r) => Number(r[2]))),
      mondayOpen: Number(monday[1]),
      mondayHigh: Number(monday[2]),
      mondayLow: Number(monday[3]),
    };
  }

  #computeLevels(ohlc) {
    return {
      tdo: ohlc.prevClose,
      dailyOpen: ohlc.open,
      dailyHigh: ohlc.high,
      dailyLow: ohlc.low,
      pdl: ohlc.prevLow,
      pdh: ohlc.prevHigh,
      pwl: ohlc.weekLow,
      pwh: ohlc.weekHigh,
      mondayOpen: ohlc.mondayOpen,
      mondayHigh: ohlc.mondayHigh,
      mondayLow: ohlc.mondayLow,
    };
  }
}
