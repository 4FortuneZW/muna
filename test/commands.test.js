import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/core/engine.js';
import { commands } from '../src/commands/index.js';

test('commands: ping membalas teks aktif', async () => {
  const engine = new Engine({});
  const result = await commands.ping(engine);
  assert.match(result, /Pong/i);
});

test('commands: chart memicu tv:chart:request lewat event bus dan menghasilkan lampiran', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT', tvChartWindow: 200, tvChartTimezone: 'Asia/Jakarta' });
  let requested = false;
  engine.on('tv:chart:request', () => {
    requested = true;
  });

  const result = await commands.chart(engine);
  assert.ok(requested, 'chart harus emit tv:chart:request');
  assert.ok(result && typeof result === 'object', 'chart harus mengembalikan objek reply');
  assert.ok(result.content?.includes('BTCUSDT') || result.files?.length > 0, 'chart reply harus menyebut symbol atau memiliki lampiran');
  assert.ok(result.content?.includes('WIB'), 'chart reply harus menyebut WIB timezone');
  assert.ok(result.content?.includes('200'), 'chart reply harus menyebut window candles');
});

test('commands: status mengembalikan informasi bot', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT', tvChartInterval: '15', tvWebhookPort: 8788 });
  engine.bootedAt = new Date().toISOString();
  const result = await commands.status(engine);
  assert.ok(result && typeof result === 'object', 'status harus mengembalikan objek reply');
  assert.ok(result.content?.includes('BTCUSDT'), 'status harus menyebut symbol');
  assert.ok(result.content?.includes('15'), 'status harus menyebut interval');
  assert.ok(result.content?.includes('8788'), 'status harus menyebut webhook port');
});

test('commands: price mengembalikan harga dari Binance', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT' });
  const result = await commands.price(engine);
  assert.ok(result && typeof result === 'object', 'price harus mengembalikan objek reply');
  assert.ok(result.content?.includes('BTCUSDT'), 'price harus menyebut symbol');
});

test('commands: help menampilkan deskripsi parameter dan tools', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT', tvChartInterval: '15', tvChartWindow: 200, tvChartTimezone: 'Asia/Jakarta', tvWebhookPort: 8788 });
  const result = await commands.help(engine);
  assert.ok(result && typeof result === 'object', 'help harus mengembalikan objek reply');
  const text = result.content;
  assert.ok(text.includes('/chart'), 'help harus menyebut /chart');
  assert.ok(text.includes('/price'), 'help harus menyebut /price');
  assert.ok(text.includes('/status'), 'help harus menyebut /status');
  assert.ok(text.includes('/help'), 'help harus menyebut /help');
  assert.ok(text.includes('symbol'), 'help harus menjelaskan parameter symbol');
  assert.ok(text.includes('interval'), 'help harus menjelaskan parameter interval');
  assert.ok(text.includes('window'), 'help harus menjelaskan parameter window');
  assert.ok(text.includes('timezone'), 'help harus menjelaskan parameter timezone');
});
