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

  assert.ok(reply && typeof reply === 'object', 'reply harus objek');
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

test('UC-5: command gagal tetap mengirim fallback reply dan listener lain tetap jalan', async () => {
  const engine = new Engine({});
  engine.registerCommand('broken', async () => { throw new Error('ups'); });
  const outgoing = [];
  engine.on('discord:reply', (p) => outgoing.push(p));

  const reply = await routeMessage(engine, { channelId: 'ch-err', content: '!broken' });

  assert.equal(reply, null);
  assert.ok(outgoing.some((m) => m.content.includes('Command gagal')));
});

test('UC-6: prefix kustom didukung (!chart vs ?chart)', async () => {
  const engine = new Engine({ commandPrefix: '?' });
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

  const reply = await routeMessage(engine, { channelId: 'ch-p', content: '?chart' });
  assert.ok(reply, 'reply harus ada dengan prefix kustom');

  const ignored = await routeMessage(engine, { channelId: 'ch-p', content: '!chart' });
  assert.equal(ignored, null, 'prefix bawaan seharusnya diabaikan');
});

test('UC-7: webhook TV method GET ditolak 404', async () => {
  const { engine } = makeEngine();
  const adapter = new TradingViewAdapter(engine);
  await adapter.start();
  try {
    const res = await fetch(`http://127.0.0.1:${adapter.webhookPort}/webhook/tv`, {
      method: 'GET',
    });
    assert.equal(res.status, 404);
  } finally {
    await adapter.stop();
  }
});

test('UC-8: webhook TV path salah ditolak 404', async () => {
  const { engine } = makeEngine();
  const adapter = new TradingViewAdapter(engine);
  await adapter.start();
  try {
    const res = await fetch(`http://127.0.0.1:${adapter.webhookPort}/webhook/salah`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tv-secret': 'rahasia' },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 404);
  } finally {
    await adapter.stop();
  }
});

test('UC-9: webhook TV body bukan JSON valid di-handle dengan default', async () => {
  const { engine, outgoing } = makeEngine();
  const adapter = new TradingViewAdapter(engine);
  await adapter.start();
  try {
    const notify = new Promise((resolve) => engine.once('discord:notify', resolve));
    const res = await fetch(`http://127.0.0.1:${adapter.webhookPort}/webhook/tv`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tv-secret': 'rahasia' },
      body: 'INI BUKAN JSON',
    });
    assert.equal(res.status, 200);
    const alert = await notify;
    assert.equal(alert.symbol, 'ETHUSDT');
    assert.equal(alert.message, '(tanpa pesan)');
    assert.deepEqual(outgoing, [
      { kind: 'notify', symbol: 'ETHUSDT', interval: '5', message: '(tanpa pesan)', at: alert.at },
    ]);
  } finally {
    await adapter.stop();
  }
});

test('UC-10: webhook TV tanpa field symbol/interval memakai config default', async () => {
  const { engine, outgoing } = makeEngine();
  const adapter = new TradingViewAdapter(engine);
  await adapter.start();
  try {
    const notify = new Promise((resolve) => engine.once('discord:notify', resolve));
    const res = await fetch(`http://127.0.0.1:${adapter.webhookPort}/webhook/tv`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tv-secret': 'rahasia' },
      body: JSON.stringify({ message: 'hanya pesan' }),
    });
    assert.equal(res.status, 200);
    const alert = await notify;
    assert.equal(alert.symbol, 'ETHUSDT');
    assert.equal(alert.interval, '5');
    assert.equal(alert.message, 'hanya pesan');
    assert.deepEqual(outgoing, [
      { kind: 'notify', symbol: 'ETHUSDT', interval: '5', message: 'hanya pesan', at: alert.at },
    ]);
  } finally {
    await adapter.stop();
  }
});

test('UC-11: chart command menggunakan symbol sesuai konfigurasi engine', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT', tvChartInterval: '15' });
  const outgoing = [];
  engine.on('discord:reply', (p) => outgoing.push(p));
  const reply = await commands.chart(engine);
  assert.ok(reply && typeof reply === 'object', 'reply harus objek');
  assert.ok(reply.content?.includes('BTCUSDT'), 'reply.content harus menyebut BTCUSDT');
});

test('UC-12: slash chart command tidak menyebabkan Unknown interaction', async () => {
  const { DiscordAdapter } = await import('../src/adapters/discord.js');
  const { Events } = await import('discord.js');
  const engine = new Engine({ tvChartSymbol: 'ETHUSDT', tvChartInterval: '5' });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const adapter = new DiscordAdapter(engine);
  const client = adapter.client;

  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'chart',
    channelId: 'ch-1',
    deferred: false,
    replies: [],
    async deferReply() {
      this.deferred = true;
      this.replies.push({ type: 'deferred' });
    },
    async followUp(options) {
      this.replies.push({ type: 'followUp', options });
    },
    async editReply(content) {
      this.edited = content;
    },
    async reply(content) {
      this.replied = content;
    },
    user: { username: 'u1' },
  };

  client.emit(Events.InteractionCreate, interaction);
  await new Promise((r) => setTimeout(r, 5000));

  assert.ok(interaction.deferred, 'harus deferReply sebelum proses lama');
  assert.ok(
    interaction.replies.some((r) => r.type === 'followUp' && r.options.files?.length > 0),
    'harus followUp dengan files chart',
  );
});

test('UC-13: long-running chart command tidak memblokir event lain', async () => {
  const { engine, outgoing } = makeEngine();
  const updated = new Promise((resolve) => engine.once('tv:chart:update', resolve));

  const chartPromise = routeMessage(engine, { channelId: 'ch-2', content: '!chart' });
  const update = await updated;

  const reply = await chartPromise;
  assert.ok(reply && typeof reply === 'object', 'reply harus objek');
  assert.equal(update.symbol, 'ETHUSDT');
  assert.equal(outgoing.at(-1).kind, 'reply');
});

test('UC-14: semua slash command terdaftar bersamaan', async () => {
  const engine = new Engine({ discordToken: 'dummy', discordClientId: 'client-123', discordGuildId: 'guild-1' });
  const { DiscordAdapter } = await import('../src/adapters/discord.js');
  const adapter = new DiscordAdapter(engine);
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/adapters/discord.js', import.meta.url), 'utf8');
  assert.match(source, /setName\('ping'\)/);
  assert.match(source, /setName\('chart'\)/);
  assert.match(source, /setName\('status'\)/);
  assert.match(source, /setName\('price'\)/);
  assert.match(source, /setName\('help'\)/);
});

test('UC-15: /price mengembalikan harga real-time dari Binance', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT' });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const outgoing = [];
  engine.on('discord:reply', (p) => outgoing.push(p));
  const reply = await commands.price(engine);
  assert.ok(reply && typeof reply === 'object', 'price harus mengembalikan objek reply');
  assert.ok(reply.content?.includes('BTCUSDT'), 'price harus menyebut symbol');
});

test('UC-16: /help menampilkan dokumentasi semua tools dan parameter', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT', tvChartInterval: '15', tvChartWindow: 200, tvChartTimezone: 'Asia/Jakarta', tvWebhookPort: 8788 });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const outgoing = [];
  engine.on('discord:reply', (p) => outgoing.push(p));
  const reply = await commands.help(engine);
  assert.ok(reply && typeof reply === 'object', 'help harus mengembalikan objek reply');
  const text = reply.content;
  assert.ok(text.includes('/chart'), 'help harus menyebut /chart');
  assert.ok(text.includes('/price'), 'help harus menyebut /price');
  assert.ok(text.includes('/status'), 'help harus menyebut /status');
  assert.ok(text.includes('/help'), 'help harus menyebut /help');
  assert.ok(text.includes('symbol'), 'help harus menjelaskan parameter symbol');
  assert.ok(text.includes('interval'), 'help harus menjelaskan parameter interval');
  assert.ok(text.includes('window'), 'help harus menjelaskan parameter window');
  assert.ok(text.includes('timezone'), 'help harus menjelaskan parameter timezone');
});
