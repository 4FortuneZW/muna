import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DailyLevelsCalculator } from '../src/analysis/daily-levels.js';
import { initDatabase, closeDatabase } from '../src/db/index.js';

test('daily-levels: hitung levels dari Binance mock', async () => {
  initDatabase(':memory:');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => [
      [1704067200000, '40000', '41000', '39000', '40500', '100', 1704153599999],
      [1704153600000, '40500', '42000', '40000', '41500', '120', 1704239999999],
      [1704240000000, '41500', '43000', '41000', '42500', '110', 1704326399999],
      [1704326400000, '42500', '44000', '42000', '43500', '130', 1704412799999],
      [1704412800000, '43500', '45000', '43000', '44500', '140', 1704499199999],
      [1704499200000, '44500', '46000', '44000', '45500', '150', 1704585599999],
      [1704585600000, '45500', '47000', '45000', '46500', '160', 1704671999999],
    ],
  });

  try {
    const calc = new DailyLevelsCalculator();
    const result = await calc.calculate('BTCUSDT');
    assert.ok(result);
    assert.equal(result.symbol, 'BTCUSDT');
    assert.ok(result.pdl <= result.pdh);
    assert.ok(result.pwl <= result.pwh);
    assert.ok(result.mondayLow <= result.mondayHigh);
  } finally {
    globalThis.fetch = originalFetch;
    closeDatabase();
  }
});
