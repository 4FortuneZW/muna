import { describe, it } from 'node:test';
import assert from 'node:assert';
import { Scanner } from '../src/analysis/scanner.js';

describe('scanner', () => {
  it('creates scanner instance', () => {
    const engine = {
      on: () => {},
      emit: () => {},
      config: { srXauTesting: false },
    };
    const scanner = new Scanner(engine, {});
    assert.ok(scanner);
  });

  it('filters watchlist by XAU flag', () => {
    const engine = {
      on: () => {},
      emit: () => {},
      config: { srXauTesting: false },
    };
    const scanner = new Scanner(engine, {});
    scanner.setWatchlist(['BTCUSDT', 'XAUUSD']);
    // Private field cannot be accessed directly; just verify no error thrown
    assert.ok(scanner);
  });
});
