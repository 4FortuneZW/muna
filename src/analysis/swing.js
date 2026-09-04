/**
 * Deteksi swing high/low dari data klines.
 *
 * Swing terdefinisi sebagai titik di mana:
 * - Swing high: high di titik i >= semua high di rentang [i-left, i+right].
 * - Swing low: low di titik i <= semua low di rentang [i-left, i+right].
 *
 * Swing juga difilter menggunakan ATR agar hanya menyimpan swing yang signifikan.
 * Kekuatan swing dibatasi maksimal 5 dan minimal 1.
 */
export function detectSwings(klines = [], options = {}) {
  const left = Number(options.left ?? 2);
  const right = Number(options.right ?? 2);
  const atrPeriod = Number(options.atrPeriod ?? 14);
  const atrMinMultiplier = Number(options.atrMinMultiplier ?? 1.5);

  if (!Array.isArray(klines) || klines.length < atrPeriod + left + right + 1) {
    return [];
  }

  const atr = calcAtr(klines, atrPeriod);
  const lastIndex = klines.length - 1;
  const swings = [];

  for (let i = left; i <= lastIndex - right; i++) {
    const candle = klines[i];
    const isHigh = klines[i - left].high <= candle.high && candle.high >= klines[i + right].high;
    const isLow = klines[i - left].low >= candle.low && candle.low <= klines[i + right].low;

    if (!isHigh && !isLow) continue;

    const distance = isHigh
      ? candle.high - Math.max(klines[i - 1].high, klines[i + 1].high)
      : Math.min(klines[i - 1].low, klines[i + 1].low) - candle.low;

    if (atr > 0 && distance < atrMinMultiplier * atr) {
      continue;
    }

    swings.push({
      price: isHigh ? candle.high : candle.low,
      type: isHigh ? 'high' : 'low',
      time: candle.time,
      strength: Math.min(5, Math.max(1, Math.round(distance / atr))) || 1,
    });
  }

  return swings;
}

function calcAtr(klines = [], period = 14) {
  if (!Array.isArray(klines) || klines.length < period + 1) return 0;

  const trs = [];
  for (let i = 1; i < klines.length; i++) {
    const prev = klines[i - 1];
    const curr = klines[i];
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    );
    trs.push(tr);
  }

  const slice = trs.slice(-period);
  if (!slice.length) return 0;
  return slice.reduce((sum, v) => sum + v, 0) / slice.length;
}
