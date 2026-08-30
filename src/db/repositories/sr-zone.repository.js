import { getDb } from '../index.js';

export class SRZoneRepository {
  static insertMany({ symbol, zones }) {
    const insert = getDb().prepare(
      `INSERT INTO sr_zones (id, symbol, price, type, strength, method, detectedAt)
       VALUES (@id, @symbol, @price, @type, @strength, @method, @detectedAt)`
    );
    const insertMany = getDb().transaction((zones) => {
      for (const zone of zones) {
        insert.run({
          id: crypto.randomUUID(),
          symbol,
          price: zone.price,
          type: zone.type,
          strength: zone.strength,
          method: zone.method,
          detectedAt: new Date().toISOString(),
        });
      }
    });
    return insertMany(zones);
  }

  static findBySymbol(symbol) {
    const stmt = getDb().prepare('SELECT * FROM sr_zones WHERE symbol = ? ORDER BY detectedAt DESC');
    return stmt.all(symbol);
  }
}
