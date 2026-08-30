import { getDb } from '../index.js';

export class AlertRepository {
  static insert({ symbol, interval, price, message, direction, confidence, source, timestamp }) {
    const id = crypto.randomUUID();
    const stmt = getDb().prepare(
      `INSERT INTO alerts (id, symbol, interval, price, message, direction, confidence, source, timestamp)
       VALUES (@id, @symbol, @interval, @price, @message, @direction, @confidence, @source, @timestamp)`
    );
    return stmt.run({ id, symbol, interval, price, message, direction, confidence, source, timestamp });
  }

  static findBySymbol(symbol, limit = 100) {
    const stmt = getDb().prepare(
      'SELECT * FROM alerts WHERE symbol = ? ORDER BY timestamp DESC LIMIT ?'
    );
    return stmt.all(symbol, limit);
  }

  static findBySymbolAndRange(symbol, start, end, limit = 100) {
    const stmt = getDb().prepare(
      'SELECT * FROM alerts WHERE symbol = ? AND timestamp >= ? AND timestamp <= ? ORDER BY timestamp DESC LIMIT ?'
    );
    return stmt.all(symbol, start, end, limit);
  }
}
