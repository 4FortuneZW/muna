import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase, closeDatabase, getDb } from '../src/db/index.js';
import { AlertRepository } from '../src/db/repositories/alert.repository.js';
import { DailyLevelsRepository } from '../src/db/repositories/daily-levels.repository.js';
import { SignalRepository } from '../src/db/repositories/signal.repository.js';
import { FiboRepository } from '../src/db/repositories/fibo.repository.js';
import { SRZoneRepository } from '../src/db/repositories/sr-zone.repository.js';

test('db: init dan schema dasar', () => {
  initDatabase(':memory:');
  const db = getDb();
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  const names = tables.map((t) => t.name);
  assert.ok(names.includes('alerts'));
  assert.ok(names.includes('daily_levels'));
  assert.ok(names.includes('signals'));
  assert.ok(names.includes('fibo_levels'));
  assert.ok(names.includes('sr_zones'));
  closeDatabase();
});

test('db: alert repository insert + findBySymbol', () => {
  initDatabase(':memory:');
  AlertRepository.insert({
    symbol: 'BTCUSDT',
    interval: '5',
    price: 50000,
    message: 'harga tembus',
    direction: 'long',
    confidence: 0.8,
    source: 'webhook',
    timestamp: new Date().toISOString(),
  });
  const rows = AlertRepository.findBySymbol('BTCUSDT');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].symbol, 'BTCUSDT');
  assert.equal(rows[0].price, 50000);
  closeDatabase();
});

test('db: daily levels upsert + findBySymbol', () => {
  initDatabase(':memory:');
  DailyLevelsRepository.upsert({
    symbol: 'BTCUSDT',
    date: '2024-01-15',
    tdo: 48000,
    dailyOpen: 48000,
    dailyHigh: 49000,
    dailyLow: 47000,
    pdl: 47000,
    pdh: 49000,
    pwl: 46000,
    pwh: 50000,
    mondayOpen: 47500,
    mondayHigh: 48500,
    mondayLow: 46500,
  });
  const row = DailyLevelsRepository.findBySymbol('BTCUSDT');
  assert.ok(row);
  assert.equal(row.tdo, 48000);
  assert.equal(row.pdl, 47000);
  closeDatabase();
});

test('db: signal repository insert + findById', () => {
  initDatabase(':memory:');
  SignalRepository.insert({
    symbol: 'BTCUSDT',
    direction: 'long',
    entry: 50000,
    sl: 49000,
    tp1: 52000,
    tp2: 54000,
    tp3: 56000,
    rr1: 2,
    rr2: 4,
    rr3: 6,
    deviationZone: 'discount',
    confidence: 'high',
    timestamp: new Date().toISOString(),
  });
  const all = SignalRepository.findBySymbol('BTCUSDT');
  assert.equal(all.length, 1);
  const found = SignalRepository.findById(all[0].id);
  assert.ok(found);
  assert.equal(found.direction, 'long');
  closeDatabase();
});

test('db: fibo repository upsert + findBySymbol', () => {
  initDatabase(':memory:');
  FiboRepository.upsert({
    symbol: 'BTCUSDT',
    swingHigh: 52000,
    swingLow: 47000,
    level23_6: 51280,
    level38_2: 50420,
    level50: 49500,
    level61_8: 48580,
    level78_6: 47720,
    calculatedAt: new Date().toISOString(),
  });
  const row = FiboRepository.findBySymbol('BTCUSDT');
  assert.ok(row);
  assert.equal(row.swingHigh, 52000);
  closeDatabase();
});

test('db: sr zone repository insertMany + findBySymbol', () => {
  initDatabase(':memory:');
  SRZoneRepository.insertMany({
    symbol: 'BTCUSDT',
    zones: [
      { price: 52000, type: 'resistance', strength: 0.9, method: 'pivot' },
      { price: 47000, type: 'support', strength: 0.8, method: 'pivot' },
    ],
  });
  const rows = SRZoneRepository.findBySymbol('BTCUSDT');
  assert.equal(rows.length, 2);
  const byPrice = rows.sort((a, b) => a.price - b.price);
  assert.equal(byPrice[0].type, 'support');
  assert.equal(byPrice[1].type, 'resistance');
  closeDatabase();
});
