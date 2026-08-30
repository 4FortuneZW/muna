import { logger } from '../core/logger.js';
import { FiboRepository } from '../db/repositories/fibo.repository.js';
import { SRZoneRepository } from '../db/repositories/sr-zone.repository.js';
import { DailyLevelsRepository } from '../db/repositories/daily-levels.repository.js';
import { SignalRepository } from '../db/repositories/signal.repository.js';
import { FiboCalculator } from '../analysis/fibonacci.js';
import { SRDetector } from '../analysis/sr.js';
import { DailyLevelsCalculator } from '../analysis/daily-levels.js';
import { SignalGenerator } from '../analysis/signal.js';

const log = logger.scope('commands');

/**
 * Fetch OHLC dari Binance API.
 */
async function fetchOHLC(symbol, interval = '1d', limit = 100) {
  const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Binance API error: ${res.status}`);
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return [];
  return rows.map((r) => ({
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }));
}

/**
 * Format harga dengan presisi sesuai symbol.
 */
function formatPrice(price, symbol) {
  if (price == null) return 'N/A';
  const isBTC = symbol.toUpperCase().includes('BTC');
  const isGold = symbol.toUpperCase().includes('XAU');
  const decimals = isBTC || isGold ? 2 : 4;
  return price.toFixed(decimals);
}

/**
 * Command: /sr <ticker>
 * Tampilkan Support/Resistance levels untuk ticker.
 */
export async function srCommand(engine, ticker) {
  if (!ticker) {
    return 'Usage: !sr <ticker>\nContoh: !sr BTCUSDT';
  }

  try {
    const symbol = ticker.toUpperCase();
    const data = await fetchOHLC(symbol, '1d', 30);
    if (data.length === 0) {
      return `Tidak dapat mengambil data untuk ${symbol}.`;
    }

    const detector = new SRDetector();
    const zones = detector.detect(symbol, data, { persist: false });

    const fiboRow = FiboRepository.findBySymbol(symbol);
    const fibo = fiboRow
      ? {
          retracement: {
            level23_6: fiboRow.level23_6,
            level38_2: fiboRow.level38_2,
            level50: fiboRow.level50,
            level61_8: fiboRow.level61_8,
            level78_6: fiboRow.level78_6,
          },
        }
      : null;

    const currentPrice = data[data.length - 1].close;
    let reply = `**${symbol} Support/Resistance Levels**\n\n`;

    const resistances = zones
      .filter((z) => z.type === 'resistance')
      .sort((a, b) => a.price - b.price);
    const supports = zones
      .filter((z) => z.type === 'support')
      .sort((a, b) => b.price - a.price);

    if (resistances.length > 0) {
      reply += '**Resistance:**\n';
      resistances.slice(0, 5).forEach((z) => {
        const dist = ((z.price - currentPrice) / currentPrice) * 100;
        reply += `- ${formatPrice(z.price, symbol)} (${z.method} - ${z.strength >= 0.7 ? 'strong' : 'medium'})\n`;
      });
      reply += '\n';
    }

    if (supports.length > 0) {
      reply += '**Support:**\n';
      supports.slice(0, 5).forEach((z) => {
        const dist = ((currentPrice - z.price) / currentPrice) * 100;
        reply += `- ${formatPrice(z.price, symbol)} (${z.method} - ${z.strength >= 0.7 ? 'strong' : 'medium'})\n`;
      });
      reply += '\n';
    }

    reply += `**Current Price:** ${formatPrice(currentPrice, symbol)}\n`;

    const nearestRes = resistances.find((r) => r.price > currentPrice);
    const nearestSup = supports.find((s) => s.price < currentPrice);
    if (nearestRes) {
      reply += `**Nearest Resistance:** ${formatPrice(nearestRes.price, symbol)} (${((nearestRes.price - currentPrice) / currentPrice * 100).toFixed(2)}% above)\n`;
    }
    if (nearestSup) {
      reply += `**Nearest Support:** ${formatPrice(nearestSup.price, symbol)} (${((currentPrice - nearestSup.price) / currentPrice * 100).toFixed(2)}% below)\n`;
    }

    return reply;
  } catch (err) {
    log.error('sr command gagal', { ticker, error: err?.message ?? String(err) });
    return 'Gagal mengambil data S/R. Silakan coba lagi.';
  }
}

/**
 * Command: /pricelevel
 * Tampilkan detailed price level analysis untuk symbol saat ini.
 */
export async function pricelevelCommand(engine) {
  const symbol = (engine.config.tvChartSymbol || 'BTCUSDT').toUpperCase();

  try {
    const [fiboRow, dailyRow] = await Promise.all([
      Promise.resolve(FiboRepository.findBySymbol(symbol)),
      Promise.resolve(DailyLevelsRepository.findBySymbol(symbol)),
    ]);

    if (!fiboRow) {
      return `Belum ada data Fibo untuk ${symbol}. Tunggu update chart atau trigger alert terlebih dahulu.`;
    }

    const fibo = {
      swingHigh: fiboRow.swingHigh,
      swingLow: fiboRow.swingLow,
      retracement: {
        level23_6: fiboRow.level23_6,
        level38_2: fiboRow.level38_2,
        level50: fiboRow.level50,
        level61_8: fiboRow.level61_8,
        level78_6: fiboRow.level78_6,
      },
      balanceLevels: {
        balance25: fiboRow.swingHigh - 0.25 * (fiboRow.swingHigh - fiboRow.swingLow),
        balance35: fiboRow.swingHigh - 0.35 * (fiboRow.swingHigh - fiboRow.swingLow),
        balance50: fiboRow.swingHigh - 0.5 * (fiboRow.swingHigh - fiboRow.swingLow),
        balance65: fiboRow.swingHigh - 0.65 * (fiboRow.swingHigh - fiboRow.swingLow),
        balance75: fiboRow.swingHigh - 0.75 * (fiboRow.swingHigh - fiboRow.swingLow),
      },
    };

    let reply = `**${symbol} Price Level Analysis**\n\n`;

    // Get current price from latest alert or data buffer
    const alerts = engine.dataBuffer.get(symbol, 1);
    const currentPrice = alerts.length > 0 ? alerts[alerts.length - 1].price : fiboRow.swingHigh;

    if (currentPrice) {
      reply += `**Current Price:** ${formatPrice(currentPrice, symbol)}\n\n`;
    }

    reply += '**Fibonacci Levels:**\n';
    Object.entries(fibo.retracement).forEach(([key, value]) => {
      const label = key.replace('level', '').replace('_', '.') + '%';
      reply += `- ${label}: ${formatPrice(value, symbol)}\n`;
    });

    reply += '\n**Balance Levels:**\n';
    Object.entries(fibo.balanceLevels).forEach(([key, value]) => {
      const label = key.replace('balance', '') + '%';
      reply += `- ${label}: ${formatPrice(value, symbol)}\n`;
    });

    if (dailyRow) {
      reply += '\n**Daily Levels:**\n';
      reply += `- TDO: ${formatPrice(dailyRow.tdo, symbol)}\n`;
      reply += `- PDL: ${formatPrice(dailyRow.pdl, symbol)} | PDH: ${formatPrice(dailyRow.pdh, symbol)}\n`;
      reply += `- PWL: ${formatPrice(dailyRow.pwl, symbol)} | PWH: ${formatPrice(dailyRow.pwh, symbol)}\n`;
      reply += `- Monday O: ${formatPrice(dailyRow.mondayOpen, symbol)} | H: ${formatPrice(dailyRow.mondayHigh, symbol)} | L: ${formatPrice(dailyRow.mondayLow, symbol)}\n`;
    }

    return reply;
  } catch (err) {
    log.error('pricelevel command gagal', { symbol, error: err?.message ?? String(err) });
    return 'Gagal mengambil data price level. Silakan coba lagi.';
  }
}

/**
 * Command: /history <timestamp>
 * Tampilkan historical signal/plan dari timestamp tertentu.
 */
export async function historyCommand(engine, timestamp) {
  if (!timestamp) {
    return 'Usage: !history <timestamp>\nContoh: !history 2024-01-15 14:30 atau !history 1705312200000';
  }

  try {
    let queryTime;
    if (/^\d+$/.test(timestamp)) {
      // Millisecond timestamp
      queryTime = new Date(Number(timestamp)).toISOString();
    } else {
      // Date string
      queryTime = new Date(timestamp).toISOString();
    }

    if (isNaN(Date.parse(queryTime))) {
      return 'Format timestamp tidak valid. Gunakan "2024-01-15 14:30" atau "1705312200000".';
    }

    const signals = SignalRepository.findBySymbol(engine.config.tvChartSymbol);
    if (!Array.isArray(signals) || signals.length === 0) {
      return `Tidak ada sinyal ditemukan untuk ${engine.config.tvChartSymbol}.`;
    }

    // Find signal at or before the query time
    const matched = signals.find((s) => s.timestamp <= queryTime) || signals[0];

    let reply = `**Historical Signal - ${matched.symbol}**\n`;
    reply += `**Timestamp:** ${matched.timestamp}\n\n`;
    reply += `**Signal:** ${matched.direction.toUpperCase()}\n`;
    reply += `**Entry:** ${formatPrice(matched.entry, matched.symbol)}\n`;
    reply += `**SL:** ${formatPrice(matched.sl, matched.symbol)}\n`;
    reply += `**TP1:** ${formatPrice(matched.tp1, matched.symbol)} (RR 1:${matched.rr1})\n`;
    reply += `**TP2:** ${formatPrice(matched.tp2, matched.symbol)} (RR 1:${matched.rr2})\n`;
    reply += `**TP3:** ${formatPrice(matched.tp3, matched.symbol)} (RR 1:${matched.rr3})\n\n`;
    reply += `**Deviation Zone:** ${matched.deviationZone}\n`;
    reply += `**Confidence:** ${matched.confidence}\n`;

    return reply;
  } catch (err) {
    log.error('history command gagal', { timestamp, error: err?.message ?? String(err) });
    return 'Gagal mengambil data history. Silakan coba lagi.';
  }
}

/**
 * Command: /risk <ticker> <direction> <entry>
 * Analisis risk untuk potential trade.
 */
export async function riskCommand(engine, ticker, direction, entry) {
  if (!ticker || !direction || !entry) {
    return 'Usage: !risk <ticker> <direction> <entry>\nContoh: !risk BTCUSDT long 50100';
  }

  try {
    const symbol = ticker.toUpperCase();
    const entryPrice = Number(entry);
    if (!['long', 'short'].includes(direction.toLowerCase())) {
      return 'Direction harus "long" atau "short".';
    }
    if (isNaN(entryPrice) || entryPrice <= 0) {
      return 'Entry price harus angka positif.';
    }

    const data = await fetchOHLC(symbol, '1d', 30);
    if (data.length === 0) {
      return `Tidak dapat mengambil data untuk ${symbol}.`;
    }

    const detector = new SRDetector();
    const zones = detector.detect(symbol, data, { persist: false });

    const fiboRow = FiboRepository.findBySymbol(symbol);
    const fibo = fiboRow
      ? {
          retracement: {
            level23_6: fiboRow.level23_6,
            level38_2: fiboRow.level38_2,
            level50: fiboRow.level50,
            level61_8: fiboRow.level61_8,
            level78_6: fiboRow.level78_6,
          },
          swingHigh: fiboRow.swingHigh,
          swingLow: fiboRow.swingLow,
        }
      : null;

    const generator = new SignalGenerator();
    const signal = generator.generate(symbol, entryPrice, direction.toLowerCase(), { fibo, srZones: zones });

    if (!signal) {
      return 'Gagal menghasilkan analisis risk.';
    }

    let reply = `**Risk Analysis - ${symbol} ${direction.toUpperCase()} @ ${formatPrice(entryPrice, symbol)}**\n\n`;
    reply += `**Entry:** ${formatPrice(signal.entry, symbol)}\n`;
    reply += `**Direction:** ${signal.direction}\n\n`;
    reply += `**Key Levels:**\n`;
    reply += `- Immediate Resistance: ${formatPrice(signal.tp1, symbol)}\n`;
    reply += `- Strong Resistance: ${formatPrice(signal.tp2, symbol)}\n`;
    reply += `- Immediate Support: ${formatPrice(signal.sl, symbol)}\n`;
    reply += `- Strong Support: ${formatPrice(signal.sl * 0.98, symbol)}\n\n`;
    reply += `**Risk Assessment:**\n`;
    reply += `- **Risk Level:** ${signal.confidence.toUpperCase()}\n`;
    reply += `- **Recommended SL:** ${formatPrice(signal.sl, symbol)}\n`;
    reply += `- **Risk per unit:** ${formatPrice(Math.abs(signal.entry - signal.sl), symbol)} (${((Math.abs(signal.entry - signal.sl) / signal.entry) * 100).toFixed(2)}%)\n`;
    reply += `- **TP1:** ${formatPrice(signal.tp1, symbol)} (RR 1:${signal.rr1})\n`;
    reply += `- **TP2:** ${formatPrice(signal.tp2, symbol)} (RR 1:${signal.rr2})\n\n`;

    if (signal.deviationWarnings.length > 0) {
      reply += `**Warnings:**\n`;
      signal.deviationWarnings.forEach((w) => {
        reply += `- ⚠️ Area deviasi ${w.replace('deviation_', '').replace('_', '-')} - waspada reversal/pullback\n`;
      });
    }

    return reply;
  } catch (err) {
    log.error('risk command gagal', { ticker, direction, entry, error: err?.message ?? String(err) });
    return 'Gagal menghitung risk analysis. Silakan coba lagi.';
  }
}
