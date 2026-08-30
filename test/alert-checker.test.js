import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AlertChecker, alertChecker } from '../src/analysis/alert-checker.js';

test('alert-checker: trigger info saat harga dekat Fibo tanpa S/R confluence', () => {
  const checker = new AlertChecker({ cooldownMs: 0, tolerancePercent: 1 });
  const fibo = {
    retracement: {
      level23_6: 52180,
      level38_2: 50420,
      level50: 49500,
      level61_8: 48580,
      level78_6: 47720,
    },
  };
  const result = checker.check('BTCUSDT', 49550, { fibo, srZones: [] });
  assert.ok(result.triggered, 'harus triggered');
  assert.equal(result.priority, 'info');
  assert.equal(result.level, 49500);
  assert.ok(result.reason.includes('Fibo level50'));
});

test('alert-checker: trigger signal saat ada confluence S/R', () => {
  const checker = new AlertChecker({ cooldownMs: 0, tolerancePercent: 1 });
  const fibo = {
    retracement: {
      level50: 49500,
      level61_8: 48580,
    },
  };
  const srZones = [
    { price: 49450, type: 'support', strength: 0.8, method: 'pivot' },
  ];
  const result = checker.check('BTCUSDT', 49550, { fibo, srZones });
  assert.ok(result.triggered, 'harus triggered');
  assert.equal(result.priority, 'signal');
  assert.ok(result.reason.includes('confluence'));
});

test('alert-checker: tidak trigger bila harga jauh dari level Fibo', () => {
  const checker = new AlertChecker({ cooldownMs: 0, tolerancePercent: 0.1 });
  const fibo = {
    retracement: { level50: 49500 },
  };
  const result = checker.check('BTCUSDT', 51000, { fibo, srZones: [] });
  assert.equal(result, null);
});

test('alert-checker: cooldown mencegah alert berulang', () => {
  const checker = new AlertChecker({ cooldownMs: 60_000, tolerancePercent: 1 });
  const fibo = { retracement: { level50: 49500 } };
  const first = checker.check('BTCUSDT', 49550, { fibo, srZones: [] });
  assert.ok(first.triggered);
  const second = checker.check('BTCUSDT', 49550, { fibo, srZones: [] });
  assert.equal(second, null, 'kedua alert harus diblokir cooldown');
});

test('alert-checker: arah long/short ditentukan oleh harga vs level + TDO', () => {
  const checker = new AlertChecker({ cooldownMs: 0, tolerancePercent: 1 });
  const fibo = { retracement: { level61_8: 48580 } };
  const dailyLevels = { tdo: 49000, pdl: 48000, pdh: 50000 };

  const longResult = checker.check('BTCUSDT', 48650, { fibo, srZones: [], dailyLevels });
  assert.equal(longResult.direction, 'long');

  const shortResult = checker.check('BTCUSDT', 48450, { fibo, srZones: [], dailyLevels });
  assert.equal(shortResult.direction, 'short');
});

test('alert-checker: tidak memicu cooldown bila tidak triggered', () => {
  const checker = new AlertChecker({ cooldownMs: 60_000, tolerancePercent: 0.1 });
  const fibo = { retracement: { level50: 49500 } };
  const result = checker.check('BTCUSDT', 60000, { fibo, srZones: [] });
  assert.equal(result, null);
  // Cek dengan trigger lalu pastikan cooldown berlaku (tanpa akses private field).
  const first = checker.check('BTCUSDT', 49540, { fibo, srZones: [] });
  assert.ok(first.triggered);
  const second = checker.check('BTCUSDT', 49540, { fibo, srZones: [] });
  assert.equal(second, null);
});
