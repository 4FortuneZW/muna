import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { validateConfig } from '../src/core/config.js';

test('config: variabel lengkap mengembalikan config dengan default TV', () => {
  process.env.DISCORD_TOKEN = 'dummy-token';
  process.env.DISCORD_CLIENT_ID = 'client-123';
  delete process.env.TV_WEBHOOK_SECRET;
  delete process.env.TV_CHART_SYMBOL;
  delete process.env.TV_CHART_INTERVAL;

  const cfg = validateConfig();
  assert.equal(cfg.discordToken, 'dummy-token');
  assert.equal(cfg.discordClientId, 'client-123');
  assert.equal(cfg.tvWebhookSecret, 'dev-secret');
  assert.equal(cfg.tvChartSymbol, 'BTCUSDT');
  assert.equal(cfg.tvChartInterval, '15');
});

test('config: gagal cepat (exit 1) bila DISCORD_TOKEN kosong', () => {
  const r = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "import { validateConfig } from './src/core/config.js'; validateConfig();"],
    {
      cwd: process.cwd(),
      env: { ...process.env, DISCORD_TOKEN: '', DISCORD_CLIENT_ID: '' },
      encoding: 'utf8',
    },
  );
  assert.equal(r.status, 1, 'harus exit 1 saat kredensial kosong');
  assert.match(r.stderr, /DISCORD_TOKEN/);
});

test('config: TradingView TIDAK memerlukan API token', () => {
  const cfg = validateConfig();
  const keys = Object.keys(cfg);
  const tvKeys = keys.filter((k) => k.toLowerCase().includes('tv'));
  assert.deepEqual(
    tvKeys.sort(),
    ['tvChartInterval', 'tvChartSymbol', 'tvChartTimezone', 'tvChartWindow', 'tvWebhookPort', 'tvWebhookSecret'],
    'TV hanya boleh punya webhook port, webhook secret, symbol, interval, window, dan timezone',
  );
  assert.ok(!/token|apikey|api_key|api[-_]?key/i.test(tvKeys.join(',')), 'tidak ada field API token untuk TV');
  assert.equal(cfg.databasePath, ':memory:', 'default database path adalah :memory:');
});
