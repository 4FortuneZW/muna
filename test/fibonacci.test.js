import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase, closeDatabase } from '../src/db/index.js';
import { FiboRepository } from '../src/db/repositories/fibo.repository.js';
import {
  FiboCalculator,
  RETRACEMENT_LEVELS,
  EXTENSION_LEVELS,
  BALANCE_LEVELS,
  MANIPULATION_LEVELS,
  DEVIATION_WATCH,
  fiboCalculator,
} from '../src/analysis/fibonacci.js';

// Helper: buat candle OHLC sintetis
function candle(o, h, l, c) {
  return { open: o, high: h, low: l, close: c };
}

test('fibonacci: ATR dihitung benar dari data OHLC', () => {
  const calc = new FiboCalculator({ atrPeriod: 14 });
  const data = [];
  for (let i = 0; i < 20; i += 1) {
    const base = 100 + i;
    data.push(candle(base, base + 2, base - 2, base + 1));
  }
  const atr = calc.calculateATR(data, 19);
  // setiap candle: TR = high-low = 4 (prevClose di dalam range)
  assert.ok(atr > 0, 'ATR harus > 0');
  assert.ok(Math.abs(atr - 4) < 0.5, `ATR ~4, got ${atr}`);
  assert.equal(calc.calculateATR([], 0), 0, 'data kosong => ATR 0');
});

test('fibonacci: ZigZag mendeteksi swing high dan low', () => {
  const calc = new FiboCalculator({ deviationPercent: 5 });
  // pola: naik 100 -> 120 (swing high), turun ke 90 (swing low), naik lagi
  const data = [];
  for (let p = 100; p <= 120; p += 5) data.push(candle(p, p, p, p));
  for (let p = 115; p >= 90; p -= 5) data.push(candle(p, p, p, p));
  for (let p = 95; p <= 115; p += 5) data.push(candle(p, p, p, p));

  const swings = calc.calculateSwingPoints(data);
  assert.ok(swings.length >= 2, `minimal 2 swing, got ${swings.length}`);
  assert.ok(swings.some((s) => s.type === 'high'), 'ada swing high');
  assert.ok(swings.some((s) => s.type === 'low'), 'ada swing low');
  const high = swings.find((s) => s.type === 'high');
  assert.equal(high.price, 120, 'swing high = 120');
  const low = swings.find((s) => s.type === 'low');
  assert.equal(low.price, 90, 'swing low = 90');
});

test('fibonacci: retracement levels sesuai rumus 23.6-78.6%', () => {
  const calc = new FiboCalculator();
  const levels = calc.calculateRetracement(52000, 47000);
  const range = 5000;
  assert.equal(levels.level23_6, 52000 - 0.236 * range);
  assert.equal(levels.level38_2, 52000 - 0.382 * range);
  assert.equal(levels.level50, 52000 - 0.5 * range);
  assert.equal(levels.level61_8, 52000 - 0.618 * range);
  assert.equal(levels.level78_6, 52000 - 0.786 * range);
  assert.equal(Object.keys(levels).length, RETRACEMENT_LEVELS.length);
  // urutan harga: 0% > 23.6% > ... > 78.6%
  assert.ok(levels.level23_6 > levels.level38_2);
  assert.ok(levels.level38_2 > levels.level50);
  assert.ok(levels.level50 > levels.level61_8);
  assert.ok(levels.level61_8 > levels.level78_6);
});

test('fibonacci: extension levels 1.618-3.618', () => {
  const calc = new FiboCalculator();
  const levels = calc.calculateExtension(52000, 47000);
  const range = 5000;
  assert.equal(levels.level161_8, 52000 + 0.618 * range);
  assert.equal(levels.level261_8, 52000 + 1.618 * range);
  assert.equal(levels.level361_8, 52000 + 2.618 * range);
  assert.equal(Object.keys(levels).length, EXTENSION_LEVELS.length);
  assert.ok(levels.level161_8 < levels.level261_8);
  assert.ok(levels.level261_8 < levels.level361_8);
});

test('fibonacci: balance levels 0.25-0.75 untuk outlook keseimbangan', () => {
  const calc = new FiboCalculator();
  const levels = calc.calculateBalanceLevels(52000, 47000);
  const range = 5000;
  assert.ok(levels, 'balance levels harus terdefinisi');
  assert.equal(levels.balance25, 52000 - 0.25 * range);
  assert.equal(levels.balance35, 52000 - 0.35 * range);
  assert.equal(levels.balance50, 52000 - 0.5 * range);
  assert.equal(levels.balance65, 52000 - 0.65 * range);
  assert.equal(levels.balance75, 52000 - 0.75 * range);
  assert.equal(Object.keys(levels).length, BALANCE_LEVELS.length);
});

test('fibonacci: manipulation levels -1.27 dan 0.27 untuk TP', () => {
  const calc = new FiboCalculator();
  const levels = calc.calculateManipulationLevels(52000, 47000);
  const range = 5000;
  assert.ok(levels, 'manipulation levels harus terdefinisi');
  // -1.27 => high + (-1.27 - 1) * range = high - 2.27 * range
  assert.equal(levels.manipulationNeg127, 52000 + (-1.27 - 1) * range);
  // 0.27 => high + (0.27 - 1) * range = high - 0.73 * range
  assert.equal(levels.manipulation027, 52000 + (0.27 - 1) * range);
  assert.equal(Object.keys(levels).length, MANIPULATION_LEVELS.length);
});

test('fibonacci: deviation watch mendeteksi area 2-2.5 dan 4-4.5', () => {
  const calc = new FiboCalculator();
  // range = 5000, mid = 49500
  // Untuk deviation ~2.3%: |price - 49500| / 5000 * 100 = 2.3 => price = 49500 + 115 = 49615
  const warnings1 = calc.checkDeviationWatch(49615, 52000, 47000);
  assert.ok(warnings1.includes('deviation_2_2.5'), 'harus terdeteksi di area 2-2.5');

  // Untuk deviation ~4.3%: |price - 49500| / 5000 * 100 = 4.3 => price = 49500 + 215 = 49715
  const warnings2 = calc.checkDeviationWatch(49715, 52000, 47000);
  assert.ok(warnings2.includes('deviation_4_4.5'), 'harus terdeteksi di area 4-4.5');

  // Di tengah: deviation 0%
  const warnings3 = calc.checkDeviationWatch(49500, 52000, 47000);
  assert.equal(warnings3.length, 0, 'tidak ada warning di tengah range');
});

test('fibonacci: noise di bawah 1.5x ATR difilter', () => {
  const calc = new FiboCalculator({ atrPeriod: 5, atrMultiplier: 1.5 });
  // Candle range besar: high-low = 10, ATR ~10. Swing delta kecil (3) < 1.5x10 = 15 => noise.
  const data = [];
  for (let p = 100; p <= 103; p += 1) data.push(candle(p, p + 5, p - 5, p));
  for (let p = 102; p >= 100; p -= 1) data.push(candle(p, p + 5, p - 5, p));
  const swings = calc.calculateSwingPoints(data, 0.1);
  const filtered = calc.filterNoise(swings, data);
  assert.ok(filtered.length < swings.length, 'swing noise harus dibuang');
});

test('fibonacci: calculate() menghasilkan level dan simpan ke DB', () => {
  initDatabase(':memory:');
  const calc = new FiboCalculator({ deviationPercent: 5 });
  const data = [];
  for (let p = 100; p <= 120; p += 5) data.push(candle(p, p, p, p));
  for (let p = 115; p >= 90; p -= 5) data.push(candle(p, p, p, p));
  for (let p = 95; p <= 115; p += 5) data.push(candle(p, p, p, p));

  const result = calc.calculate('BTCUSDT', data);
  assert.ok(result, 'calculate harus mengembalikan hasil');
  assert.equal(result.swingHigh, 120);
  assert.equal(result.swingLow, 90);
  assert.ok(result.retracement.level50);
  assert.ok(result.extension.level161_8);
  assert.ok(result.balanceLevels, 'balance levels harus ada');
  assert.ok(result.balanceLevels.balance50);
  assert.ok(result.manipulationLevels, 'manipulation levels harus ada');
  assert.ok(result.manipulationLevels.manipulation027);

  const stored = FiboRepository.findBySymbol('BTCUSDT');
  assert.ok(stored, 'fibo tersimpan di DB');
  assert.equal(stored.swingHigh, 120);
  assert.equal(stored.swingLow, 90);
  closeDatabase();
});

test('fibonacci: data pendek mengembalikan null tanpa error', () => {
  const result = fiboCalculator.calculate('BTCUSDT', [candle(1, 2, 0.5, 1.5)]);
  assert.equal(result, null);
});
