import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AlertFilter, alertFilter, YokaBarScanner, yokaBarScanner } from '../src/analysis/alert-filter.js';

test('alert-filter: primary symbol always allowed', () => {
  const filter = new AlertFilter({
    primarySymbols: ['BTCUSDT', 'XAUUSD'],
    watchlist: ['BTCUSDT', 'ETHUSDT', 'XAUUSD'],
  });
  const result = filter.check('BTCUSDT', { volume: 10_000, liquidity: 10_000 });
  assert.ok(result.allowed);
  assert.equal(result.priority, 1);
  assert.equal(result.reason, 'primary_symbol');
});

test('alert-filter: secondary symbol allowed if passes filters', () => {
  const filter = new AlertFilter({
    primarySymbols: ['BTCUSDT'],
    watchlist: ['BTCUSDT', 'ETHUSDT'],
    minVolume: 50_000_000,
    minLiquidity: 100_000,
  });
  const result = filter.check('ETHUSDT', { volume: 60_000_000, liquidity: 150_000 });
  assert.ok(result.allowed);
  assert.equal(result.priority, 2);
});

test('alert-filter: secondary symbol rejected if volume too low', () => {
  const filter = new AlertFilter({
    primarySymbols: ['BTCUSDT'],
    watchlist: ['BTCUSDT', 'ETHUSDT'],
    minVolume: 50_000_000,
  });
  const result = filter.check('ETHUSDT', { volume: 10_000, liquidity: 150_000 });
  assert.ok(!result.allowed);
  assert.equal(result.reason, 'volume_too_low');
});

test('alert-filter: symbol not in watchlist rejected', () => {
  const filter = new AlertFilter({
    primarySymbols: ['BTCUSDT'],
    watchlist: ['BTCUSDT'],
  });
  const result = filter.check('DOGEUSDT', {});
  assert.ok(!result.allowed);
  assert.equal(result.reason, 'not_in_watchlist');
});

test('alert-filter: max concurrent limit enforced', () => {
  const filter = new AlertFilter({
    primarySymbols: ['BTCUSDT'],
    maxConcurrent: 2,
  });
  filter.acquire('BTCUSDT');
  filter.acquire('BTCUSDT');
  const result = filter.check('BTCUSDT');
  assert.ok(!result.allowed);
  assert.equal(result.reason, 'max_concurrent_reached');
  filter.release('BTCUSDT');
  const afterRelease = filter.check('BTCUSDT');
  assert.ok(afterRelease.allowed);
});

test('yokabar: RVOL dihitung benar', () => {
  const scanner = new YokaBarScanner();
  const volumes = [100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200];
  // period=10, slice last 10 = [110..200], sma=155, current=200, RVOL=200/155=1.29
  const rvol = scanner.calculateRVOL(volumes, 10);
  assert.ok(rvol > 1.2 && rvol < 1.4, `RVOL ~1.29, got ${rvol}`);
});

test('yokabar: ER(5) dihitung benar untuk trend kuat', () => {
  const scanner = new YokaBarScanner();
  // 6 close: 100, 105, 110, 115, 120, 130
  // netChange = |130-100| = 30
  // sumChanges = |100-105|+|105-110|+|110-115|+|115-120|+|120-130| = 5+5+5+5+10 = 30
  // ER = 30/30 = 1.0
  const closes = [100, 105, 110, 115, 120, 130];
  const er = scanner.calculateER(closes, 5);
  assert.ok(Math.abs(er - 1.0) < 0.01, `ER ~1.0, got ${er}`);
});

test('yokabar: CLV dihitung benar', () => {
  const scanner = new YokaBarScanner();
  // High=110, Low=100, Close=108
  // CLV_bull = (108-100)/(110-100) = 0.8
  const clv = scanner.calculateCLV(110, 100, 108, 'bull');
  assert.equal(clv, 0.8);
  // CLV_bear = (110-108)/(110-100) = 0.2
  const clvBear = scanner.calculateCLV(110, 100, 108, 'bear');
  assert.equal(clvBear, 0.2);
});

test('yokabar: sweep size dihitung benar', () => {
  const scanner = new YokaBarScanner();
  const sweep = scanner.calculateSweep(50000, 50075, 500);
  assert.equal(sweep, 0.15);
});

test('yokabar: location score sesuai aturan', () => {
  const scanner = new YokaBarScanner();
  assert.equal(scanner.calculateLocationScore({ nearPDL: true }), 3);
  assert.equal(scanner.calculateLocationScore({ nearVAH: true, nearWeeklyLiquidity: true }), 5);
  assert.equal(scanner.calculateLocationScore({ nearPOC: true }), -3);
  assert.equal(scanner.calculateLocationScore({ inMiddle: true }), -3);
});

test('yokabar: score candidate passed jika location > 0 dan total >= 7', () => {
  const scanner = new YokaBarScanner();
  const result = scanner.scoreCandidate({
    rvol: 1.8,
    er: 0.58,
    clv: 0.82,
    sweep: 0.15,
    locationScore: 3,
    reclaimBars: 2,
  });
  assert.ok(result.passed, `score ${result.totalScore} harus passed`);
  assert.ok(result.totalScore >= 7);
});

test('yokabar: score candidate failed jika location <= 0', () => {
  const scanner = new YokaBarScanner();
  const result = scanner.scoreCandidate({
    rvol: 2.0,
    er: 0.6,
    clv: 0.8,
    sweep: 0.2,
    locationScore: -3,
    reclaimBars: 1,
  });
  assert.ok(!result.passed, 'location jelek harus dibuang');
});

test('yokabar: isValidLocation sesuai aturan 0.25*ATR dan 0.30*ATR', () => {
  const scanner = new YokaBarScanner();
  // atr=100, keyLevel=50025 (dist=25 <= 25), poc=49950 (dist=50 >= 30) => valid
  assert.ok(scanner.isValidLocation(50000, 50025, 49950, 100));
  // dist to key > 0.25*ATR (25 vs 26) => invalid
  assert.ok(!scanner.isValidLocation(50000, 50026, 49950, 100));
  // dist to POC < 0.30*ATR (dist=20 < 30) => invalid
  assert.ok(!scanner.isValidLocation(50000, 50025, 49980, 100));
});
