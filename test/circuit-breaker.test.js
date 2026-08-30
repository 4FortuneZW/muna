import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CircuitBreaker } from '../src/core/circuit-breaker.js';
import { retry } from '../src/core/retry.js';

test('circuit-breaker: closed ke open setelah threshold gagal', async () => {
  const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 1000 });
  let count = 0;
  const fn = async () => {
    count += 1;
    throw new Error('gagal');
  };

  await assert.rejects(() => cb.execute(fn));
  await assert.rejects(() => cb.execute(fn));

  assert.equal(cb.state, 'OPEN');
  await assert.rejects(() => cb.execute(fn), /diblokir/);
});

test('circuit-breaker: half-open recovery setelah timeout', async () => {
  const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100 });
  await assert.rejects(async () => cb.execute(async () => { throw new Error('x'); }));
  assert.equal(cb.state, 'OPEN');

  await new Promise((r) => setTimeout(r, 150));
  let called = false;
  await cb.execute(async () => { called = true; return 'ok'; });
  assert.ok(called);
  assert.equal(cb.state, 'HALF_OPEN');
});

test('retry: berhasil pada percobaan kedua', async () => {
  let count = 0;
  const result = await retry(
    async () => {
      count += 1;
      if (count < 2) throw new Error('sementara');
      return 'sukses';
    },
    { attempts: 3, baseDelayMs: 10 }
  );
  assert.equal(result, 'sukses');
  assert.equal(count, 2);
});

test('retry: gagal setelah semua percobaan', async () => {
  let count = 0;
  await assert.rejects(
    retry(
      async () => {
        count += 1;
        throw new Error('permanent');
      },
      { attempts: 2, baseDelayMs: 10 }
    ),
    /permanent/
  );
  assert.equal(count, 2);
});
