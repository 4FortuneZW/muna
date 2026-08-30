import { getDb } from '../index.js';

export class DailyLevelsRepository {
  static upsert({ symbol, date, tdo, dailyOpen, dailyHigh, dailyLow, pdl, pdh, pwl, pwh, mondayOpen, mondayHigh, mondayLow }) {
    const stmt = getDb().prepare(
      `INSERT INTO daily_levels (symbol, date, tdo, dailyOpen, dailyHigh, dailyLow, pdl, pdh, pwl, pwh, mondayOpen, mondayHigh, mondayLow)
       VALUES (@symbol, @date, @tdo, @dailyOpen, @dailyHigh, @dailyLow, @pdl, @pdh, @pwl, @pwh, @mondayOpen, @mondayHigh, @mondayLow)
       ON CONFLICT(symbol, date) DO UPDATE SET
         tdo = excluded.tdo,
         dailyOpen = excluded.dailyOpen,
         dailyHigh = excluded.dailyHigh,
         dailyLow = excluded.dailyLow,
         pdl = excluded.pdl,
         pdh = excluded.pdh,
         pwl = excluded.pwl,
         pwh = excluded.pwh,
         mondayOpen = excluded.mondayOpen,
         mondayHigh = excluded.mondayHigh,
         mondayLow = excluded.mondayLow`
    );
    return stmt.run({ symbol, date, tdo, dailyOpen, dailyHigh, dailyLow, pdl, pdh, pwl, pwh, mondayOpen, mondayHigh, mondayLow });
  }

  static findBySymbol(symbol) {
    const stmt = getDb().prepare('SELECT * FROM daily_levels WHERE symbol = ? ORDER BY date DESC LIMIT 1');
    return stmt.get(symbol);
  }
}
