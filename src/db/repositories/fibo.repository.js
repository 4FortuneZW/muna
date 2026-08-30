import { getDb } from '../index.js';

export class FiboRepository {
  static upsert({ symbol, swingHigh, swingLow, level23_6, level38_2, level50, level61_8, level78_6, calculatedAt }) {
    const id = crypto.randomUUID();
    const stmt = getDb().prepare(
      `INSERT INTO fibo_levels (id, symbol, swingHigh, swingLow, level23_6, level38_2, level50, level61_8, level78_6, calculatedAt)
       VALUES (@id, @symbol, @swingHigh, @swingLow, @level23_6, @level38_2, @level50, @level61_8, @level78_6, @calculatedAt)`
    );
    return stmt.run({ id, symbol, swingHigh, swingLow, level23_6, level38_2, level50, level61_8, level78_6, calculatedAt });
  }

  static findBySymbol(symbol) {
    const stmt = getDb().prepare('SELECT * FROM fibo_levels WHERE symbol = ? ORDER BY calculatedAt DESC LIMIT 1');
    return stmt.get(symbol);
  }
}
