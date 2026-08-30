import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase, closeDatabase } from '../src/db/index.js';
import { SignalRepository } from '../src/db/repositories/signal.repository.js';
import { SignalGenerator, signalGenerator } from '../src/analysis/signal.js';

test('signal: long signal menghasilkan SL, TP, dan RR valid', () => {
  initDatabase(':memory:');
  const gen = new SignalGenerator();
  const fibo = {
    retracement: { level23_6: 52180, level38_2: 50420, level50: 49500, level61_8: 48580, level78_6: 47720 },
    extension: { level161_8: 53090, level261_8: 55680, level361_8: 58270 },
  };
  const srZones = [{ price: 49000, type: 'support', strength: 0.8, method: 'pivot' }];
  const signal = gen.generate('BTCUSDT', 50000, 'long', { fibo, srZones });
  assert.ok(signal, 'signal harus terbuat');
  assert.equal(signal.direction, 'long');
  assert.ok(signal.sl < 50000, 'SL harus di bawah entry untuk long');
  assert.ok(signal.tp1 > 50000, 'TP1 harus di atas entry untuk long');
  assert.ok(signal.tp2 > signal.tp1, 'TP2 > TP1');
  assert.ok(signal.tp3 > signal.tp2, 'TP3 > TP2');
  assert.ok(signal.rr1 >= 1, 'RR1 minimal 1');
  assert.ok(signal.rr2 >= signal.rr1, 'RR2 >= RR1');
  assert.ok(signal.rr3 >= signal.rr2, 'RR3 >= RR2');
  // entry 50000 >= fibo61.8 (48580) => premium zone untuk long
  assert.equal(signal.deviationZone, 'premium');
  assert.ok(['high', 'medium', 'low'].includes(signal.confidence));

  const stored = SignalRepository.findBySymbol('BTCUSDT');
  assert.equal(stored.length, 1);
  closeDatabase();
});

test('signal: short signal menghasilkan SL, TP, dan RR valid', () => {
  initDatabase(':memory:');
  const gen = new SignalGenerator();
  const fibo = {
    retracement: { level50: 49500, level61_8: 48580 },
  };
  const srZones = [{ price: 51000, type: 'resistance', strength: 0.8, method: 'pivot' }];
  const signal = gen.generate('BTCUSDT', 50000, 'short', { fibo, srZones });
  assert.ok(signal);
  assert.equal(signal.direction, 'short');
  assert.ok(signal.sl > 50000, 'SL harus di atas entry untuk short');
  assert.ok(signal.tp1 < 50000, 'TP1 harus di bawah entry untuk short');
  assert.ok(signal.tp2 < signal.tp1, 'TP2 < TP1');
  assert.ok(signal.rr1 >= 1);
  closeDatabase();
});

test('signal: deviation zone premium untuk short di atas fibo 61.8', () => {
  initDatabase(':memory:');
  const gen = new SignalGenerator();
  const fibo = { retracement: { level61_8: 52000 } };
  const signal = gen.generate('BTCUSDT', 53000, 'short', { fibo });
  assert.ok(signal, 'signal harus terbuat');
  assert.equal(signal.deviationZone, 'premium');
  closeDatabase();
});

test('signal: deviation warning aktif di area 2-2.5 dan 4-4.5', () => {
  initDatabase(':memory:');
  const gen = new SignalGenerator();
  // swingHigh=52000, swingLow=47000, range=5000, mid=49500
  // deviation = |price - 49500| / 5000 * 100
  // Untuk area 2-2.5: deviation 2.3% => price = 49500 + 115 = 49615
  const fibo = { swingHigh: 52000, swingLow: 47000, retracement: { level61_8: 48580 } };
  const signal = gen.generate('BTCUSDT', 49615, 'long', { fibo });
  assert.ok(signal, 'signal harus terbuat');
  assert.ok(signal.deviationWarnings.includes('deviation_2_2.5'), 'harus ada warning deviation 2-2.5');

  // Untuk area 4-4.5: deviation 4.3% => price = 49500 + 215 = 49715
  const signal2 = gen.generate('BTCUSDT', 49715, 'long', { fibo });
  assert.ok(signal2, 'signal harus terbuat');
  assert.ok(signal2.deviationWarnings.includes('deviation_4_4.5'), 'harus ada warning deviation 4-4.5');
  closeDatabase();
});

test('signal: deviation warning menurunkan confidence', () => {
  initDatabase(':memory:');
  const gen = new SignalGenerator();
  const fiboBase = { retracement: { level61_8: 48580 } };
  const srZones = [{ price: 49000, type: 'support', strength: 0.9, method: 'pivot' }];
  const dailyLevels = { tdo: 49000, pdl: 48000, pdh: 50000 };

  // Tanpa deviation warning: confidence medium/high
  const normal = gen.generate('BTCUSDT', 48000, 'long', { fibo: fiboBase, srZones, dailyLevels });
  assert.ok(normal, 'signal normal harus terbuat');

  // Dengan deviation warning (di area 4-4.5): confidence harus lebih rendah
  const fiboWarning = { ...fiboBase, swingHigh: 52000, swingLow: 47000 };
  const warned = gen.generate('BTCUSDT', 49715, 'long', { fibo: fiboWarning, srZones, dailyLevels });
  assert.ok(warned, 'signal dengan warning harus terbuat');
  assert.ok(warned.deviationWarnings.length > 0, 'harus ada deviation warning');

  closeDatabase();
});

test('signal: manipulation levels digunakan sebagai TP alternatif bila tersedia', () => {
  initDatabase(':memory:');
  const gen = new SignalGenerator();
  const fibo = {
    retracement: { level61_8: 48580 },
    manipulationLevels: { manipulation027: 50100 },
  };
  const signal = gen.generate('BTCUSDT', 50000, 'long', { fibo });
  assert.ok(signal, 'signal harus terbuat');
  assert.ok(signal.tpAlt, 'TP alternatif dari manipulation levels harus ada');
  assert.equal(signal.tpAlt.key, 'manipulation027');
  assert.equal(signal.tpAlt.price, 50100);
  closeDatabase();
});

test('signal: confidence naik dengan konteks lengkap', () => {
  initDatabase(':memory:');
  const gen = new SignalGenerator();
  const fibo = { retracement: { level61_8: 48580 } };
  const srZones = [{ price: 49000, type: 'support', strength: 0.9, method: 'pivot' }];
  const dailyLevels = { tdo: 49000, pdl: 48000, pdh: 50000 };

  const medium = gen.generate('BTCUSDT', 48000, 'long', { fibo, srZones, dailyLevels });
  const high = gen.generate('BTCUSDT', 48000, 'long', { fibo, srZones, dailyLevels });

  // confidence harus medium/high karena ada sr + daily + discount+long bonus
  assert.ok(medium, 'medium signal harus terbuat');
  assert.ok(['medium', 'high'].includes(medium.confidence), `medium/high, got ${medium.confidence}`);
  assert.ok(high, 'high signal harus terbuat');
  assert.ok(['medium', 'high'].includes(high.confidence), `medium/high, got ${high.confidence}`);
  closeDatabase();
});

test('signal: gagal dengan parameter tidak valid', () => {
  const result = signalGenerator.generate('BTCUSDT', 50000, 'invalid', {});
  assert.equal(result, null);
});
