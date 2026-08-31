import { describe, it } from 'node:test';
import assert from 'node:assert';
import { calcPivotLevels } from '../src/analysis/pivot.js';

describe('pivot calculation', () => {
  it('calculates daily pivot levels', () => {
    const klines = [
      { time: 1, open: 100, high: 110, low: 90, close: 105, volume: 10 },
      { time: 2, open: 105, high: 115, low: 95, close: 110, volume: 12 },
    ];
    const levels = calcPivotLevels(klines, 'daily');
    assert.ok(Array.isArray(levels));
    assert.ok(levels.length >= 5);
    assert.ok(levels.some((l) => l.label === 'PP'));
    assert.ok(levels.some((l) => l.label === 'R1'));
    assert.ok(levels.some((l) => l.label === 'S1'));
  });

  it('returns empty array for empty input', () => {
    const levels = calcPivotLevels([], 'daily');
    assert.deepEqual(levels, []);
  });
});
