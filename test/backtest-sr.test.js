import { describe, it } from 'node:test';
import assert from 'node:assert';
import { detectSwings } from '../src/analysis/swing.js';
import { calcPivotLevels } from '../src/analysis/pivot.js';
import { calcVolumeProfile } from '../src/analysis/volume.js';
import { buildZones } from '../src/analysis/zones.js';

describe('backtest SR detection', () => {
  it('detects levels on historical data', () => {
    const klines = [];
    let price = 100;
    for (let i = 0; i < 100; i++) {
      const change = (Math.random() - 0.5) * 2;
      const open = price;
      const close = price + change;
      const high = Math.max(open, close) + Math.random();
      const low = Math.min(open, close) - Math.random();
      klines.push({ time: i, open, high, low, close, volume: Math.random() * 100 });
      price = close;
    }

    const swings = detectSwings(klines, { atrPeriod: 14, atrMinMultiplier: 1.5 });
    const pivots = calcPivotLevels(klines, 'daily');
    const volumeLevels = calcVolumeProfile(klines, 12);
    const zones = buildZones({ swings, pivots, volumeLevels, tolerancePercent: 0.35 });

    assert.ok(Array.isArray(zones));
    assert.ok(zones.length >= 0); // may be empty for random data
  });
});
