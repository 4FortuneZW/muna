import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/core/engine.js';
import { routeMessage } from '../src/commands/router.js';
import { commands } from '../src/commands/index.js';
import { TradingViewAdapter } from '../src/adapters/tradingview.js';

function makeEngine() {
  const engine = new Engine({
    tvChartSymbol: 'ETHUSDT',
    tvChartInterval: '5',
    tvWebhookSecret: 'rahasia',
    tvWebhookPort: 0,
  });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  engine.on('tv:chart:request', () => {
    engine.emit('tv:chart:update', {
      symbol: engine.config.tvChartSymbol,
      interval: engine.config.tvChartInterval,
      at: new Date().toISOString(),
    });
  });
  const outgoing = [];
  engine.on('discord:reply', (p) => outgoing.push({ kind: 'reply', ...p }));
  engine.on('discord:notify', (p) => outgoing.push({ kind: 'notify', ...p }));
  return { engine, outgoing };
}

test('UC-1: !ping dibalas lewat event discord:reply', async () => {
  const { engine, outgoing } = makeEngine();
  const reply = await routeMessage(engine, { channelId: 'ch-1', content: '!ping' });

  assert.match(reply, /Pong/i);
  assert.deepEqual(outgoing, [
    { kind: 'reply', channelId: 'ch-1', content: reply },
  ]);
});

test('UC-2: !chart menghasilkan discord:reply dan tv:chart:update', async () => {
  const { engine, outgoing } = makeEngine();
  const updated = new Promise((resolve) => engine.once('tv:chart:update', resolve));

  const reply = await routeMessage(engine, { channelId: 'ch-2', content: '!chart' });
  const update = await updated;

  assert.match(reply, /ETHUSDT/);
  assert.equal(update.symbol, 'ETHUSDT');
  assert.equal(outgoing.at(-1).kind, 'reply');
  assert.equal(outgoing.at(-1).channelId, 'ch-2');
});

test('UC-2: pesan tanpa prefix atau command tak dikenal diabaikan', async () => {
  const { engine, outgoing } = makeEngine();
  assert.equal(await routeMessage(engine, { channelId: 'c', content: 'halo bot' }), null);
  assert.equal(await routeMessage(engine, { channelId: 'c', content: '!tidakada' }), null);
  assert.equal(outgoing.length, 0);
});

test('UC-3: webhook TV dengan secret valid mengalir sampai discord:notify', async () => {
  const { engine, outgoing } = makeEngine();
  const adapter = new TradingViewAdapter(engine);
  await adapter.start();

  try {
    const notify = new Promise((resolve) => engine.once('discord:notify', resolve));
    const res = await fetch(`http://127.0.0.1:${adapter.webhookPort}/webhook/tv`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tv-secret': 'rahasia' },
      body: JSON.stringify({ message: 'harga menembus 3000' }),
    });

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });

    const alert = await notify;
    assert.equal(alert.symbol, 'ETHUSDT');
    assert.equal(alert.interval, '5');
    assert.equal(alert.message, 'harga menembus 3000');
    assert.deepEqual(outgoing, [
      { kind: 'notify', symbol: 'ETHUSDT', interval: '5', message: 'harga menembus 3000', at: alert.at },
    ]);
  } finally {
    await adapter.stop();
  }
});

test('UC-4: webhook TV dengan secret salah ditolak 401 tanpa notify', async () => {
  const { engine, outgoing } = makeEngine();
  const adapter = new TradingViewAdapter(engine);
  await adapter.start();

  try {
    const res = await fetch(`http://127.0.0.1:${adapter.webhookPort}/webhook/tv`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tv-secret': 'salah' },
      body: JSON.stringify({ message: 'intrusi' }),
    });

    assert.equal(res.status, 401);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(outgoing.length, 0);
  } finally {
    await adapter.stop();
  }
});
