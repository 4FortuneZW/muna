import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DataBuffer } from '../src/core/data-buffer.js';

test('data-buffer: add dan get data', () => {
  const buf = new DataBuffer({ maxSize: 5 });
  buf.add('BTCUSDT', { price: 50000, interval: '5' });
  buf.add('BTCUSDT', { price: 50100, interval: '5' });
  const rows = buf.get('BTCUSDT');
  assert.equal(rows.length, 2);
  assert.equal(rows[1].price, 50100);
});

test('data-buffer: memotong data melebihi maxSize', () => {
  const buf = new DataBuffer({ maxSize: 2 });
  buf.add('BTCUSDT', { price: 1 });
  buf.add('BTCUSDT', { price: 2 });
  buf.add('BTCUSDT', { price: 3 });
  const rows = buf.get('BTCUSDT');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].price, 2);
  assert.equal(rows[1].price, 3);
});

test('data-buffer: symbols mengembalikan daftar symbol', () => {
  const buf = new DataBuffer();
  buf.add('BTCUSDT', { price: 1 });
  buf.add('ETHUSDT', { price: 2 });
  assert.deepEqual(buf.symbols.sort(), ['BTCUSDT', 'ETHUSDT']);
});
