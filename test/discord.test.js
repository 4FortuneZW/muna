import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/core/engine.js';
import { DiscordAdapter } from '../src/adapters/discord.js';

test('discord: adapter dapat dikonstruksi tanpa koneksi (intents terdaftar)', () => {
  const engine = new Engine({ discordToken: 'dummy' });
  const adapter = new DiscordAdapter(engine);
  assert.equal(adapter.name, 'discord');
});

test('discord: adapter tidak boleh mengimpor adapter lain (arsitektur event bus)', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/adapters/discord.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /tradingview/i, 'discord adapter tidak boleh tahu tradingview');
  assert.match(source, /from 'discord\.js'/);
});
