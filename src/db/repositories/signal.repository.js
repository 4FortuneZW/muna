import { getDb } from '../index.js';

export class SignalRepository {
  static insert({ symbol, direction, entry, sl, tp1, tp2, tp3, rr1, rr2, rr3, deviationZone, confidence, timestamp }) {
    const id = crypto.randomUUID();
    const stmt = getDb().prepare(
      `INSERT INTO signals (id, symbol, direction, entry, sl, tp1, tp2, tp3, rr1, rr2, rr3, deviationZone, confidence, timestamp)
       VALUES (@id, @symbol, @direction, @entry, @sl, @tp1, @tp2, @tp3, @rr1, @rr2, @rr3, @deviationZone, @confidence, @timestamp)`
    );
    return stmt.run({ id, symbol, direction, entry, sl, tp1, tp2, tp3, rr1, rr2, rr3, deviationZone, confidence, timestamp });
  }

  static findBySymbol(symbol, limit = 50) {
    const stmt = getDb().prepare(
      'SELECT * FROM signals WHERE symbol = ? ORDER BY timestamp DESC LIMIT ?'
    );
    return stmt.all(symbol, limit);
  }

  static findById(id) {
    const stmt = getDb().prepare('SELECT * FROM signals WHERE id = ?');
    return stmt.get(id);
  }
}
