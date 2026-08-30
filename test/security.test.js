import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeString, sanitizePayload } from '../src/core/sanitize.js';
import { RateLimiter } from '../src/core/rate-limiter.js';

test('sanitize: menghilangkan control characters', () => {
  const result = sanitizeString("hello\x00\x1fworld");
  assert.equal(result, 'helloworld');
});

test('sanitize: memotong string超过 maxLength', () => {
  const result = sanitizeString('abcdef', 3);
  assert.equal(result, 'abc');
});

test('sanitize: payload objek disanitasi', () => {
  const result = sanitizePayload({ message: "tes\x00", nested: { a: "b\x1f" } });
  assert.equal(result.message, 'tes');
  assert.equal(result.nested.a, 'b');
});

test('rate-limiter: membatasi melebihi threshold', () => {
  const limiter = new RateLimiter({ windowMs: 1000, maxHits: 2 });
  assert.ok(limiter.check('ip-1'));
  assert.ok(limiter.check('ip-1'));
  assert.ok(!limiter.check('ip-1'));
});

test('rate-limiter: ip berbeda saling bebas', () => {
  const limiter = new RateLimiter({ windowMs: 1000, maxHits: 1 });
  assert.ok(limiter.check('ip-1'));
  assert.ok(!limiter.check('ip-1'));
  assert.ok(limiter.check('ip-2'));
});
