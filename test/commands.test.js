import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/core/engine.js';
import { commands } from '../src/commands/index.js';
import { initDatabase, closeDatabase } from '../src/db/index.js';
import { SignalRepository } from '../src/db/repositories/signal.repository.js';
import { FiboRepository } from '../src/db/repositories/fibo.repository.js';

// Mock config untuk test
const mockConfig = {
  discordToken: 'test-token',
  discordClientId: 'test-client-id',
  discordGuildId: null,
  discordAlertChannelId: null,
  tvWebhookSecret: 'dev-secret',
  tvWebhookPort: 8788,
  tvChartSymbol: 'BTCUSDT',
  tvChartInterval: '15',
  commandPrefix: '!',
  logLevel: 'error',
  databasePath: ':memory:',
};

// Helper: mock fetch untuk Binance API
function mockBinanceResponse(symbol, interval = '1d', limit = 100) {
  const data = [];
  let price = 50000;
  for (let i = 0; i < limit; i += 1) {
    const open = price;
    const high = price + Math.random() * 500;
    const low = price - Math.random() * 500;
    const close = price + (Math.random() - 0.5) * 200;
    data.push([Date.now() - (limit - i) * 86400000, open, high, low, close, Math.random() * 1000]);
    price = close;
  }
  return { ok: true, json: () => Promise.resolve(data) };
}

// Override fetch untuk test
global.fetch = async (url) => {
  if (url.includes('api.binance.com')) {
    return mockBinanceResponse('BTCUSDT');
  }
  return { ok: true, json: () => Promise.resolve([]) };
};

test('commands: sr command ada dan menerima ticker', async () => {
  initDatabase(':memory:');
  const engine = new Engine(mockConfig);
  const handler = commands.sr;
  assert.ok(typeof handler === 'function', 'sr harus function');
  const result = await handler(engine, 'BTCUSDT');
  assert.ok(typeof result === 'string', 'hasil harus string');
  assert.ok(result.length > 0, 'hasil tidak boleh kosong');
  closeDatabase();
});

test('commands: pricelevel command ada', async () => {
  initDatabase(':memory:');
  const engine = new Engine(mockConfig);
  const handler = commands.pricelevel;
  assert.ok(typeof handler === 'function', 'pricelevel harus function');
  const result = await handler(engine);
  assert.ok(typeof result === 'string', 'hasil harus string');
  closeDatabase();
});

test('commands: history command menerima timestamp', async () => {
  initDatabase(':memory:');
  const engine = new Engine(mockConfig);
  // Insert a dummy signal first
  SignalRepository.insert({
    symbol: 'BTCUSDT',
    direction: 'long',
    entry: 50000,
    sl: 49000,
    tp1: 51800,
    tp2: 53800,
    tp3: 55800,
    rr1: 1.8,
    rr2: 3.8,
    rr3: 5.8,
    deviationZone: 'premium',
    confidence: 'medium',
    timestamp: new Date().toISOString(),
  });
  const handler = commands.history;
  assert.ok(typeof handler === 'function', 'history harus function');
  const result = await handler(engine, '2024-01-15 14:30');
  assert.ok(typeof result === 'string', 'hasil harus string');
  assert.ok(result.includes('Historical Signal'), 'harus mengandung Historical Signal');
  closeDatabase();
});

test('commands: risk command menerima ticker, direction, entry', async () => {
  initDatabase(':memory:');
  const engine = new Engine(mockConfig);
  const handler = commands.risk;
  assert.ok(typeof handler === 'function', 'risk harus function');
  const result = await handler(engine, 'BTCUSDT', 'long', '50100');
  assert.ok(typeof result === 'string', 'hasil harus string');
  assert.ok(result.length > 0, 'hasil tidak boleh kosong');
  closeDatabase();
});

test('commands: risk gagal dengan parameter tidak valid', async () => {
  initDatabase(':memory:');
  const engine = new Engine(mockConfig);
  const handler = commands.risk;
  const result = await handler(engine, 'BTCUSDT', 'invalid', '50100');
  assert.ok(typeof result === 'string', 'hasil harus string error message');
  assert.ok(result.toLowerCase().includes('direction') || result.toLowerCase().includes('invalid'), 'harus menyebutkan direction error');
  closeDatabase();
});
