import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/core/engine.js';
import { TradingViewAdapter } from '../src/adapters/tradingview.js';

// ── Inspector: 5 menit chart update + timestamp untuk BTCUSD ──
// Fokus: memverifikasi bahwa tv:chart:update untuk BTCUSD 5m
// menghasilkan timestamp valid dan metadata yang benar.

function makeBTCUSDEngine() {
  return new Engine({
    tvChartSymbol: 'BTCUSD',
    tvChartInterval: '5',
    tvWebhookSecret: 'rahasia',
    tvWebhookPort: 0,
  });
}

test('chart: tv:chart:update untuk BTCUSD 5m memiliki timestamp ISO valid', async () => {
  const engine = makeBTCUSDEngine();
  new TradingViewAdapter(engine);

  const updates = [];
  engine.on('tv:chart:update', (payload) => updates.push(payload));

  // Trigger manual update (seperti perintah !chart)
  engine.emit('tv:chart:request');

  // Tunggu sebentar untuk event diproses
  await new Promise((r) => setTimeout(r, 50));

  assert.equal(updates.length, 1, 'harus menghasilkan 1 update');
  const payload = updates[0];

  // Symbol harus BTCUSD
  assert.equal(payload.symbol, 'BTCUSD', 'symbol harus BTCUSD');

  // Interval harus 5
  assert.equal(payload.interval, '5', 'interval harus 5 (5 menit)');

  // Timestamp harus ada dan valid ISO 8601
  assert.ok(payload.at, 'payload harus memiliki field at');
  assert.ok(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(payload.at),
    `timestamp harus format ISO 8601, got: ${payload.at}`
  );

  // Timestamp harus roughly sekarang (tidak lebih dari 5 detik yang lalu)
  const ts = new Date(payload.at).getTime();
  const now = Date.now();
  assert.ok(
    Math.abs(now - ts) < 5000,
    `timestamp harus mendekati waktu sekarang, delta: ${Math.abs(now - ts)}ms`
  );
});

test('chart: tv:chart:request memicu update dengan metadata lengkap', async () => {
  const engine = makeBTCUSDEngine();
  new TradingViewAdapter(engine);

  const update = new Promise((resolve) => engine.once('tv:chart:update', resolve));
  engine.emit('tv:chart:request');
  const payload = await update;

  // Verifikasi struktur payload
  assert.ok(payload.symbol, 'symbol harus diisi');
  assert.ok(payload.interval, 'interval harus diisi');
  assert.ok(payload.at, 'at (timestamp) harus diisi');

  // Verifikasi tipe data
  assert.equal(typeof payload.symbol, 'string');
  assert.equal(typeof payload.interval, 'string');
  assert.equal(typeof payload.at, 'string');

  // Verifikasi interval adalah string numeric yang merepresentasikan menit
  assert.ok(/^\d+$/.test(payload.interval), 'interval harus berupa string numerik');
  assert.equal(Number(payload.interval), 5, 'interval numeric harus 5');
});

test('chart: emit tv:chart:update multiple times menghasilkan timestamp berbeda', async () => {
  const engine = makeBTCUSDEngine();
  new TradingViewAdapter(engine);

  const timestamps = [];
  engine.on('tv:chart:update', (payload) => timestamps.push(payload.at));

  // Trigger 3 update berturut-turut
  engine.emit('tv:chart:request');
  await new Promise((r) => setTimeout(r, 30));
  engine.emit('tv:chart:request');
  await new Promise((r) => setTimeout(r, 30));
  engine.emit('tv:chart:request');
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(timestamps.length, 3, 'harus menghasilkan 3 timestamp');
  
  // Setiap timestamp harus unik
  const unique = new Set(timestamps);
  assert.equal(unique.size, 3, 'setiap timestamp harus unik');
});

test('chart: adapter start/stop tidak mengganggu timestamp generation', async () => {
  const engine = makeBTCUSDEngine();
  const adapter = new TradingViewAdapter(engine);
  await adapter.start();

  // Tunggu sebentar untuk memastikan timer berjalan
  await new Promise((r) => setTimeout(r, 100));

  const update = new Promise((resolve) => engine.once('tv:chart:update', resolve));
  
  // Trigger manual update saat timer berjalan
  engine.emit('tv:chart:request');
  const payload = await update;

  assert.equal(payload.symbol, 'BTCUSD');
  assert.equal(payload.interval, '5');
  assert.ok(payload.at);

  await adapter.stop();
});

test('chart: payload tv:chart:update sesuai schema yang diharapkan', async () => {
  const engine = makeBTCUSDEngine();
  new TradingViewAdapter(engine);

  const update = new Promise((resolve) => engine.once('tv:chart:update', resolve));
  engine.emit('tv:chart:request');
  const payload = await update;

  // Schema validation
  const expectedKeys = ['symbol', 'interval', 'at'];
  const actualKeys = Object.keys(payload);
  
  assert.deepEqual(
    actualKeys.sort(),
    expectedKeys.sort(),
    'payload harus memiliki exactly symbol, interval, at'
  );
});
