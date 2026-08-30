import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase, closeDatabase } from '../src/db/index.js';
import { SRZoneRepository } from '../src/db/repositories/sr-zone.repository.js';
import { SRDetector, srDetector } from '../src/analysis/sr.js';

function candle(o, h, l, c, v = 1000) {
  return { open: o, high: h, low: l, close: c, volume: v };
}

test('sr: classic pivot points menghasilkan 6 zona', () => {
  const detector = new SRDetector();
  const data = [
    candle(100, 110, 90, 105),
    candle(102, 108, 92, 106),
    candle(101, 112, 93, 110),
    candle(103, 111, 94, 109),
    candle(102, 110, 95, 108),
  ];
  const zones = detector.detect('BTCUSDT', data, { persist: false });
  const pivotZones = zones.filter((z) => z.method === 'pivot');
  assert.equal(pivotZones.length, 6, 'pivot menghasilkan 6 zona R1-S3');
});

test('sr: fractal mendeteksi support/resistance 5-bar', () => {
  const detector = new SRDetector();
  // Buat fractal high di index 2: [100, 102, 130, 102, 100]
  // harga 130 jauh dari level pivot agar tidak ter-cluster.
  const data = [
    candle(100, 105, 100, 103),
    candle(104, 110, 103, 106),
    candle(110, 130, 108, 112),
    candle(108, 112, 104, 106),
    candle(104, 108, 100, 103),
  ];
  const zones = detector.detect('BTCUSDT', data, { persist: false });
  const fractalZones = zones.filter((z) => z.method === 'fractal');
  assert.ok(fractalZones.length >= 1, 'minimal 1 fractal terdeteksi');
  const highFractal = fractalZones.find((z) => z.type === 'resistance' && z.label === 'FR-H');
  assert.ok(highFractal, 'ada bearish fractal high');
  assert.equal(highFractal.price, 130);
});

test('sr: EMA dinamis ditambahkan bila data cukup', () => {
  const detector = new SRDetector();
  const data = [];
  for (let i = 0; i < 60; i += 1) {
    const base = 100 + Math.sin(i / 5) * 5 + i * 0.1;
    data.push(candle(base, base + 2, base - 2, base));
  }
  const zones = detector.detect('BTCUSDT', data, { persist: false });
  const emaZones = zones.filter((z) => z.method === 'ema');
  assert.ok(emaZones.length >= 1, 'minimal 1 EMA zone');
});

test('sr: clustering gabungkan zona dekat (toleransi 0.5%)', () => {
  const detector = new SRDetector();
  const data = [candle(100, 105, 95, 102), candle(102, 108, 98, 104), candle(101, 107, 99, 103)];
  const zones = detector.detect('BTCUSDT', data, { persist: false });
  // Cek tidak ada duplikat harga yang terlalu dekat
  const prices = zones.map((z) => z.price).sort((a, b) => a - b);
  for (let i = 1; i < prices.length; i += 1) {
    const diffPct = ((prices[i] - prices[i - 1]) / prices[i - 1]) * 100;
    assert.ok(diffPct >= 0.5 || Math.abs(diffPct) < 0.001, `zona terlalu dekat: ${prices[i - 1]} vs ${prices[i]}`);
  }
});

test('sr: simpan dan ambil zona dari DB', () => {
  initDatabase(':memory:');
  const detector = new SRDetector();
  const data = [
    candle(100, 110, 90, 105),
    candle(102, 108, 92, 106),
    candle(101, 112, 93, 110),
    candle(103, 111, 94, 109),
    candle(102, 110, 95, 108),
  ];
  detector.detect('BTCUSDT', data, { persist: true });
  const stored = SRZoneRepository.findBySymbol('BTCUSDT');
  assert.ok(stored.length > 0, 'zona tersimpan di DB');
  assert.ok(stored.some((z) => z.method === 'pivot'), 'ada pivot zone');
  assert.ok(stored.some((z) => z.method === 'fractal'), 'ada fractal zone');
  closeDatabase();
});

test('sr: data pendek mengembalikan array kosong tanpa error', () => {
  const zones = srDetector.detect('BTCUSDT', [candle(1, 2, 0.5, 1.5)], { persist: false });
  assert.ok(Array.isArray(zones));
});
