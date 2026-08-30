import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Engine } from '../src/core/engine.js';
import { Logger } from '../src/core/logger.js';

function stubAdapter(name) {
  return {
    name,
    started: false,
    stopped: false,
    async start() {
      this.started = true;
    },
    async stop() {
      this.stopped = true;
    },
  };
}

test('engine: boot menjalankan semua adapter dan emit engine:ready', async () => {
  const engine = new Engine({});
  const a = stubAdapter('discord');
  const b = stubAdapter('tradingview');
  engine.registerAdapter(a);
  engine.registerAdapter(b);

  const ready = new Promise((resolve) => engine.once('engine:ready', resolve));
  await engine.boot();
  const payload = await ready;

  assert.ok(a.started, 'adapter discord harus start');
  assert.ok(b.started, 'adapter tradingview harus start');
  assert.deepEqual(payload.adapters, ['discord', 'tradingview']);
});

test('engine: shutdown memanggil stop pada semua adapter', async () => {
  const engine = new Engine({});
  const a = stubAdapter('discord');
  engine.registerAdapter(a);
  await engine.boot();
  await engine.shutdown();
  assert.ok(a.stopped);
});

test('engine: registerCommand menyimpan handler di registry', () => {
  const engine = new Engine({});
  const handler = async () => 'ok';
  engine.registerCommand('ping', handler);
  assert.equal(engine.commands.get('ping'), handler);
});

test('engine: adapter dan command tidak saling terikat (komunikasi via event bus)', async () => {
  const engine = new Engine({});
  const received = [];
  engine.on('discord:message', (msg) => received.push(msg));
  engine.emit('discord:message', { content: '!chart', author: 'u1' });
  await Promise.resolve();
  assert.equal(received.length, 1);
  assert.equal(received[0].content, '!chart');
});

test('engine: safe-emit — listener error dicatat, listener lain tetap jalan', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bot-log-'));
  try {
    const log = new Logger({ dir, minLevel: 'debug', scope: 'eval' });
    const engine = new Engine({}, log);
    let survivor = false;

    engine.on('discord:message', () => {
      throw new Error('boom-simulasi-bug');
    });
    engine.on('discord:message', () => {
      survivor = true;
    });

    const result = engine.emit('discord:message', { content: '!ping', author: 'u1' });
    assert.equal(result, true, 'emit tetap sukses walau listener pertama crash');
    assert.ok(survivor, 'listener kedua tetap dieksekusi');

    const errorLog = readFileSync(join(dir, 'error.log'), 'utf8');
    assert.match(errorLog, /listener gagal/);
    assert.match(errorLog, /boom-simulasi-bug/);
    assert.match(errorLog, /discord:message/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('engine: stats mencatat hitungan event untuk evaluasi', () => {
  const engine = new Engine({});
  engine.emit('a');
  engine.emit('a');
  engine.emit('b');
  assert.equal(engine.stats.events.a, 2);
  assert.equal(engine.stats.events.b, 1);
});
