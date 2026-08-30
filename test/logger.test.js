import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '../src/core/logger.js';

function makeLogger(scope = 'test') {
  const dir = mkdtempSync(join(tmpdir(), 'bot-log-'));
  const log = new Logger({ dir, minLevel: 'debug', scope });
  return { log, dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('logger: menulis JSON-lines yang bisa diparse dengan level & scope', () => {
  const { log, dir, cleanup } = makeLogger();
  try {
    log.info('halo', { a: 1 });
    log.error('gagal', { b: 2 });

    const lines = readFileSync(join(dir, 'bot.log'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(lines.length, 2);
    assert.equal(lines[0].level, 'info');
    assert.equal(lines[0].scope, 'test');
    assert.deepEqual(lines[0].data, { a: 1 });
    assert.equal(lines[1].level, 'error');

    const errLines = readFileSync(join(dir, 'error.log'), 'utf8').trim().split('\n');
    assert.equal(errLines.length, 1, 'error.log hanya berisi warn/error');
  } finally {
    cleanup();
  }
});

test('logger: field sensitif direduksi (token/secret tidak pernah masuk log)', () => {
  const { log, dir, cleanup } = makeLogger();
  try {
    log.info('cek', {
      token: 'DISCORD_TOKEN_ASLI',
      clientSecret: 'rahasia',
      nested: { apiKey: 'tv-key', aman: 'data-user' },
    });

    const line = readFileSync(join(dir, 'bot.log'), 'utf8').trim();
    assert.match(line, /\[REDACTED\]/);
    assert.doesNotMatch(line, /DISCORD_TOKEN_ASLI|rahasia|tv-key/);
    assert.match(line, /data-user/);
  } finally {
    cleanup();
  }
});

test('logger: minLevel menyaring debug saat LOG_LEVEL=info', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bot-log-'));
  try {
    const log = new Logger({ dir, minLevel: 'info', scope: 'filter' });
    log.debug('tidak terekam');
    log.warn('terekam');
    const lines = readFileSync(join(dir, 'bot.log'), 'utf8').trim().split('\n');
    assert.equal(lines.length, 1);
    assert.match(lines[0], /terekam/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
