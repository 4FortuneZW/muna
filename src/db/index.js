import Database from 'better-sqlite3';
import { logger } from '../core/logger.js';
import fs from 'node:fs';

const log = logger.scope('db');

let db = null;

export function getDb() {
  if (!db) {
    throw new Error('Database belum diinisialisasi. Panggil initDatabase() terlebih dahulu.');
  }
  return db;
}

export function initDatabase(path = ':memory:') {
  if (db) {
    return db;
  }

  if (path !== ':memory:' && !fs.existsSync(path)) {
    fs.mkdirSync(path, { recursive: true });
  }

  db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      interval TEXT NOT NULL,
      price REAL,
      message TEXT,
      direction TEXT,
      confidence REAL,
      source TEXT DEFAULT 'webhook',
      timestamp TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_levels (
      symbol TEXT NOT NULL,
      date TEXT NOT NULL,
      tdo REAL,
      dailyOpen REAL,
      dailyHigh REAL,
      dailyLow REAL,
      pdl REAL,
      pdh REAL,
      pwl REAL,
      pwh REAL,
      mondayOpen REAL,
      mondayHigh REAL,
      mondayLow REAL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (symbol, date)
    );

    CREATE TABLE IF NOT EXISTS signals (
      id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      direction TEXT NOT NULL,
      entry REAL NOT NULL,
      sl REAL NOT NULL,
      tp1 REAL NOT NULL,
      tp2 REAL NOT NULL,
      tp3 REAL NOT NULL,
      rr1 REAL NOT NULL,
      rr2 REAL NOT NULL,
      rr3 REAL NOT NULL,
      deviationZone TEXT,
      confidence TEXT,
      timestamp TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fibo_levels (
      id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      swingHigh REAL NOT NULL,
      swingLow REAL NOT NULL,
      level23_6 REAL NOT NULL,
      level38_2 REAL NOT NULL,
      level50 REAL NOT NULL,
      level61_8 REAL NOT NULL,
      level78_6 REAL NOT NULL,
      calculatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sr_zones (
      id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      price REAL NOT NULL,
      type TEXT NOT NULL,
      strength REAL NOT NULL,
      method TEXT NOT NULL,
      detectedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_alerts_symbol_ts ON alerts(symbol, timestamp);
    CREATE INDEX IF NOT EXISTS idx_signals_symbol_ts ON signals(symbol, timestamp);
    CREATE INDEX IF NOT EXISTS idx_fibo_symbol ON fibo_levels(symbol);
    CREATE INDEX IF NOT EXISTS idx_sr_symbol ON sr_zones(symbol);
  `);

  log.info('database initialized', { path });
  return db;
}

export function closeDatabase() {
  if (db) {
    db.close();
    db = null;
    log.info('database closed');
  }
}
