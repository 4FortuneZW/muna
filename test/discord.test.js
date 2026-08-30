import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/core/engine.js';
import { DiscordAdapter } from '../src/adapters/discord.js';
import { Events } from 'discord.js';
import { commands } from '../src/commands/index.js';

test('discord: adapter dapat dikonstruksi tanpa koneksi (intents terdaftar)', () => {
  const engine = new Engine({ discordToken: 'dummy' });
  const adapter = new DiscordAdapter(engine);
  assert.equal(adapter.name, 'discord');
});

test('discord: adapter tidak boleh mengimpor adapter lain (arsitektur event bus)', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/adapters/discord.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /adapters\/tradingview\.js|from\s+['"]\.\/tradingview|require\(.*tradingview/i,
    'discord adapter tidak boleh mengimpor tradingview');
  assert.match(source, /from 'discord\.js'/);
});

test('discord: slash command terdaftar untuk ping, chart, status, price, dan help', async () => {
  const engine = new Engine({ discordToken: 'dummy', discordClientId: 'client-123', discordGuildId: 'guild-1' });
  const adapter = new DiscordAdapter(engine);

  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/adapters/discord.js', import.meta.url), 'utf8');
  assert.match(source, /setName\('ping'\)/);
  assert.match(source, /setName\('chart'\)/);
  assert.match(source, /setName\('status'\)/);
  assert.match(source, /setName\('price'\)/);
  assert.match(source, /setName\('help'\)/);
});

test('discord: slash command ping dijalankan via interaction', async () => {
  const engine = new Engine({ discordToken: 'dummy' });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const adapter = new DiscordAdapter(engine);
  const client = adapter.client;

  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'ping',
    channelId: 'ch-1',
    deferred: false,
    replies: [],
    async deferReply() {
      this.deferred = true;
      this.replies.push({ type: 'deferred' });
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
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(interaction.deferred, 'slash ping harus deferReply agar konsisten');
  assert.equal(interaction.edited, 'Pong! Muna aktif.');
});

test('discord: slash command chart memicu tv:chart:request', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT', tvChartInterval: '15' });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const adapter = new DiscordAdapter(engine);
  const client = adapter.client;

  let chartRequested = false;
  engine.on('tv:chart:request', () => {
    chartRequested = true;
  });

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

  assert.ok(chartRequested, 'tv:chart:request harus diemit');
  assert.ok(interaction.deferred, 'slash chart harus deferReply');
  assert.ok(interaction.replies.some((r) => r.type === 'followUp' && r.options.files?.length > 0), 'harus mengirim followUp dengan files');
});

test('discord: slash command tidak dikenali mengembalikan ephemeral error', async () => {
  const engine = new Engine({ discordToken: 'dummy' });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const adapter = new DiscordAdapter(engine);
  const client = adapter.client;

  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'tidakada',
    channelId: 'ch-1',
    deferred: false,
    replies: [],
    async deferReply() {
      this.deferred = true;
      this.replies.push({ type: 'deferred' });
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
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(interaction.replied.content, 'Command tidak dikenali.');
  assert.equal(interaction.replied.ephemeral, true);
});

test('discord: slash command status menampilkan konfigurasi bot', async () => {
  const engine = new Engine({ discordToken: 'dummy', tvChartSymbol: 'BTCUSDT', tvChartInterval: '15', tvWebhookPort: 8788 });
  engine.bootedAt = new Date().toISOString();
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const adapter = new DiscordAdapter(engine);
  const client = adapter.client;

  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'status',
    channelId: 'ch-1',
    deferred: false,
    replies: [],
    async deferReply() {
      this.deferred = true;
      this.replies.push({ type: 'deferred' });
    },
    async editReply(content) {
      this.edited = typeof content === 'string' ? content : content?.content ?? JSON.stringify(content);
    },
    async reply(content) {
      this.replied = content;
    },
    user: { username: 'u1' },
  };

  client.emit(Events.InteractionCreate, interaction);
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(interaction.deferred, 'slash status harus deferReply');
  const text = interaction.edited || '';
  assert.ok(text.includes('BTCUSDT'), 'status harus menyebut symbol');
  assert.ok(text.includes('15'), 'status harus menyebut interval');
  assert.ok(text.includes('8788'), 'status harus menyebut webhook port');
});

test('discord: slash command price menampilkan harga Binance', async () => {
  const engine = new Engine({ discordToken: 'dummy', tvChartSymbol: 'BTCUSDT' });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const adapter = new DiscordAdapter(engine);
  const client = adapter.client;

  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'price',
    channelId: 'ch-1',
    deferred: false,
    replies: [],
    async deferReply() {
      this.deferred = true;
      this.replies.push({ type: 'deferred' });
    },
    async editReply(content) {
      this.edited = typeof content === 'string' ? content : content?.content ?? JSON.stringify(content);
    },
    async reply(content) {
      this.replied = content;
    },
    user: { username: 'u1' },
  };

  client.emit(Events.InteractionCreate, interaction);
  await new Promise((r) => setTimeout(r, 10000));

  assert.ok(interaction.deferred, 'slash price harus deferReply');
  const text = interaction.edited || '';
  assert.ok(text.includes('BTCUSDT'), 'price harus menyebut symbol');
});

test('discord: slash command help menampilkan dokumentasi command', async () => {
  const engine = new Engine({ discordToken: 'dummy', tvChartSymbol: 'BTCUSDT', tvChartInterval: '15', tvChartWindow: 200, tvChartTimezone: 'Asia/Jakarta', tvWebhookPort: 8788 });
  for (const [name, handler] of Object.entries(commands)) {
    engine.registerCommand(name, handler);
  }
  const adapter = new DiscordAdapter(engine);
  const client = adapter.client;

  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'help',
    channelId: 'ch-1',
    deferred: false,
    replies: [],
    async deferReply() {
      this.deferred = true;
      this.replies.push({ type: 'deferred' });
    },
    async editReply(content) {
      this.edited = typeof content === 'string' ? content : content?.content ?? JSON.stringify(content);
    },
    async reply(content) {
      this.replied = content;
    },
    user: { username: 'u1' },
  };

  client.emit(Events.InteractionCreate, interaction);
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(interaction.deferred, 'slash help harus deferReply');
  const text = interaction.edited || '';
  assert.ok(text.includes('/chart'), 'help harus menyebut /chart');
  assert.ok(text.includes('/price'), 'help harus menyebut /price');
  assert.ok(text.includes('/status'), 'help harus menyebut /status');
  assert.ok(text.includes('/help'), 'help harus menyebut /help');
  assert.ok(text.includes('symbol'), 'help harus menjelaskan parameter symbol');
  assert.ok(text.includes('interval'), 'help harus menjelaskan parameter interval');
  assert.ok(text.includes('window'), 'help harus menjelaskan parameter window');
  assert.ok(text.includes('timezone'), 'help harus menjelaskan parameter timezone');
});
