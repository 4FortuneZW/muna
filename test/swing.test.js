import { describe, it } from 'node:test';
import assert from 'node:assert';
import { detectSwings } from '../src/analysis/swing.js';

describe('swing detection', () => {
  it('detects swing high/low', () => {
    const klines = [
      { time: 1, open: 100, high: 102, low: 98, close: 101, volume: 10 },
      { time: 2, open: 101, high: 105, low: 100, close: 104, volume: 12 },
      { time: 3, open: 104, high: 106, low: 103, close: 105, volume: 11 },
      { time: 4, open: 105, high: 104, low: 100, close: 101, volume: 13 },
      { time: 5, open: 101, high: 103, low: 99, close: 100, volume: 10 },
      { time: 6, open: 100, high: 102, low: 97, close: 101, volume: 11 },
      { time: 7, open: 101, high: 105, low: 100, close: 104, volume: 12 },
      { time: 8, open: 104, high: 106, low: 102, close: 105, volume: 11 },
    ];
    const swings = detectSwings(klines, { atrPeriod: 2, atrMinMultiplier: 0 });
    assert.ok(Array.isArray(swings));
    assert.ok(swings.some((s) => s.type === 'high'));
    assert.ok(swings.some((s) => s.type === 'low'));
  });

  it('returns empty array for insufficient data', () => {
    const klines = [
      { time: 1, open: 100, high: 102, low: 98, close: 101, volume: 10 },
    ];
    const swings = detectSwings(klines, { atrPeriod: 2, atrMinMultiplier: 0 });
    assert.deepEqual(swings, []);
  });
});
