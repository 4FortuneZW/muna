import { describe, it } from 'node:test';
import assert from 'node:assert';
import { buildZones } from '../src/analysis/zones.js';
import { findNearestLevels, checkProximity } from '../src/analysis/trigger.js';

describe('zones and trigger', () => {
  it('builds clustered zones', () => {
    const zones = buildZones({
      swings: [{ price: 100, type: 'high', strength: 2 }],
      pivots: [{ price: 100.2, type: 'resistance', method: 'pivot-daily', strength: 1 }],
      volumeLevels: [],
      tolerancePercent: 0.35,
    });
    assert.ok(Array.isArray(zones));
    assert.ok(zones.length >= 1);
  });

  it('finds nearest levels', () => {
    const zones = buildZones({
      swings: [{ price: 100, type: 'high', strength: 2 }],
      pivots: [],
      volumeLevels: [],
      tolerancePercent: 0.35,
    });
    const nearest = findNearestLevels({ price: 99.9, zones });
    assert.ok(nearest.resistance);
  });

  it('detects proximity trigger', () => {
    const zones = buildZones({
      swings: [{ price: 100, type: 'high', strength: 2 }],
      pivots: [],
      volumeLevels: [],
      tolerancePercent: 0.35,
    });
    const proximity = checkProximity({ price: 99.9, zones, thresholdPercent: 0.2 });
    assert.strictEqual(proximity.triggered, true);
    assert.ok(proximity.level);
  });
});
