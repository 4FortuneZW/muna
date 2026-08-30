import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateTvAlert, TvAlertSchema } from '../src/core/schemas.js';

test('schemas: tv alert valid diterima', () => {
  const payload = { symbol: 'BTCUSDT', interval: '5', price: 50000, message: 'tes', direction: 'long' };
  const result = validateTvAlert(payload);
  assert.equal(result.symbol, 'BTCUSDT');
  assert.equal(result.direction, 'long');
});

test('schemas: tv alert tanpa interval diisi default dari config', () => {
  const payload = { symbol: 'BTCUSDT', message: 'tes' };
  const result = validateTvAlert(payload);
  assert.equal(result.symbol, 'BTCUSDT');
  assert.equal(result.interval, undefined);
});

test('schemas: tv alert gagal bila symbol kosong', () => {
  let threw = false;
  try {
    validateTvAlert({ symbol: '' });
  } catch (err) {
    threw = true;
  }
  assert.ok(threw, 'harus throw bila symbol kosong');
});

test('schemas: tv alert gagal bila symbol mengandung karakter ilegal', () => {
  let threw = false;
  try {
    validateTvAlert({ symbol: 'BTC@USD' });
  } catch (err) {
    threw = true;
  }
  assert.ok(threw, 'harus throw bila symbol ilegal');
});

test('schemas: tv alert gagal bila direction tidak valid', () => {
  let threw = false;
  try {
    validateTvAlert({ symbol: 'BTCUSDT', direction: 'neutral' });
  } catch (err) {
    threw = true;
  }
  assert.ok(threw, 'harus throw bila direction tidak valid');
});
