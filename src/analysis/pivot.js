/**
 * Hitung level pivot (standard) dari data klines.
 *
 * `kind` bisa `daily` atau `weekly`.
 * - daily: agregasi OHLC per hari terakhir.
 * - weekly: agregasi OHLC per minggu terakhir.
 *
 * Rumus pivot standard:
 * PP = (High + Low + Close) / 3
 * R1 = 2*PP - Low, R2 = PP + (High - Low), R3 = High + 2*(PP - Low)
 * S1 = 2*PP - High, S2 = PP - (High - Low), S3 = Low - 2*(High - PP)
 */
export function calcPivotLevels(klines = [], kind = 'daily') {
  if (!Array.isArray(klines) || klines.length === 0) return [];

  const source = kind === 'weekly'
    ? aggregateWeekly(klines)
    : aggregateDaily(klines);

  if (!source) return [];

  const { high, low, close } = source;
  const pp = (high + low + close) / 3;

  const levels = [
    { price: (high + 2 * pp) / 1, type: 'resistance', method: `pivot-${kind}`, label: 'R3' },
    { price: (2 * pp) + high - low, type: 'resistance', method: `pivot-${kind}`, label: 'R2' },
    { price: pp + high - low, type: 'resistance', method: `pivot-${kind}`, label: 'R1' },
    { price: pp, type: 'pivot', method: `pivot-${kind}`, label: 'PP' },
    { price: pp - (high - low), type: 'support', method: `pivot-${kind}`, label: 'S1' },
    { price: (2 * pp) - high - low, type: 'support', method: `pivot-${kind}`, label: 'S2' },
    { price: (low - 2 * (high - pp)) / 1, type: 'support', method: `pivot-${kind}`, label: 'S3' },
  ];

  return levels.map((level) => ({
    ...level,
    time: source.time,
    strength: kind === 'weekly' ? 2 : 1,
  }));
}

function aggregateDaily(klines = []) {
  const dayMs = 24 * 60 * 60;
  const byDay = new Map();

  for (const k of klines) {
    const day = Math.floor(k.time / dayMs);
    const current = byDay.get(day);
    if (!current) {
      byDay.set(day, { open: k.open, high: k.high, low: k.low, close: k.close, time: k.time });
      continue;
    }
    current.high = Math.max(current.high, k.high);
    current.low = Math.min(current.low, k.low);
    current.close = k.close;
  }

  const days = Array.from(byDay.values());
  if (!days.length) return null;
  return days[days.length - 1];
}

function aggregateWeekly(klines = []) {
  const dayMs = 24 * 60 * 60;
  const byWeek = new Map();

  for (const k of klines) {
    const date = new Date(k.time * 1000);
    const dayOfWeek = date.getUTCDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(date);
    monday.setUTCDate(date.getUTCDate() + mondayOffset);
    const weekKey = Math.floor(monday.getTime() / dayMs);

    const current = byWeek.get(weekKey);
    if (!current) {
      byWeek.set(weekKey, { open: k.open, high: k.high, low: k.low, close: k.close, time: k.time });
      continue;
    }
    current.high = Math.max(current.high, k.high);
    current.low = Math.min(current.low, k.low);
    current.close = k.close;
  }

  const weeks = Array.from(byWeek.values());
  if (!weeks.length) return null;
  return weeks[weeks.length - 1];
}
