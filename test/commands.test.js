import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/core/engine.js';
import { commands } from '../src/commands/index.js';

test('commands: ping membalas teks aktif', async () => {
  const engine = new Engine({});
  const result = await commands.ping(engine);
  assert.match(result, /Pong/i);
});

test('commands: chart memicu tv:chart:request lewat event bus', async () => {
  const engine = new Engine({ tvChartSymbol: 'BTCUSDT' });
  let requested = false;
  engine.on('tv:chart:request', () => {
    requested = true;
  });

  const result = await commands.chart(engine);
  assert.ok(requested, 'chart harus emit tv:chart:request');
  assert.match(result, /BTCUSDT/);
});
