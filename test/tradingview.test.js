import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Engine } from '../src/core/engine.js';
import { TradingViewAdapter } from '../src/adapters/tradingview.js';

function makeEngine() {
  const engine = new Engine({
    tvChartSymbol: 'ETHUSDT',
    tvChartInterval: '5',
    tvWebhookSecret: 'rahasia',
  });
  return engine;
}

test('tradingview: event tv:chart:request memicu tv:chart:update', async () => {
  const engine = makeEngine();
  new TradingViewAdapter(engine);

  const update = new Promise((resolve) => engine.once('tv:chart:update', resolve));
  engine.emit('tv:chart:request');
  const payload = await update;

  assert.equal(payload.symbol, 'ETHUSDT');
  assert.equal(payload.interval, '5');
});

test('tradingview: tv:alert di-relay ke discord:notify', async () => {
  const engine = makeEngine();
  new TradingViewAdapter(engine);

  const notify = new Promise((resolve) => engine.once('discord:notify', resolve));
  engine.emit('tv:alert', { symbol: 'ETHUSDT', message: 'harga tembus' });
  const payload = await notify;

  assert.equal(payload.message, 'harga tembus');
});

test('tradingview: start/stop mengelola timer placeholder tanpa error', async () => {
  const engine = makeEngine();
  const adapter = new TradingViewAdapter(engine);
  await adapter.start();
  await adapter.stop();
});

test('tradingview: TIDAK menggunakan API token sama sekali', () => {
  const source = readFileSync(new URL('../src/adapters/tradingview.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /token|apikey|api[_-]?key|authorization|bearer/i,
    'adapter TradingView tidak boleh bergantung pada API token');
  assert.doesNotMatch(source, /require\(|from ['"](?!\.|node:)/,
    'tidak boleh impor library eksternal (komunikasi hanya via event bus)');
});
