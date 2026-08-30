import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

const REDACT_KEYS = /^(token|secret|password|authorization|api[-_]?key|apikey|discordtoken|clientsecret)$/i;
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function redact(value, depth = 0) {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'string' && value.length > 500) return value.slice(0, 500) + '…';
    return value;
  }
  if (depth > 4) return '[deep]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = REDACT_KEYS.test(k) ? '[REDACTED]' : redact(v, depth + 1);
  }
  return out;
}

export class Logger {
  #dir;
  #minLevel;
  #maxBytes;
  #scope;

  constructor({ dir = process.env.LOG_DIR ?? 'logs', minLevel, maxBytes = 5 * 1024 * 1024, scope = 'app' } = {}) {
    this.#dir = dir;
    this.#minLevel = LEVELS[minLevel ?? process.env.LOG_LEVEL ?? 'info'];
    this.#maxBytes = maxBytes;
    this.#scope = scope;
  }

  scope(name) {
    return new Logger({
      dir: this.#dir,
      minLevel: Object.entries(LEVELS).find(([, v]) => v === this.#minLevel)?.[0],
      maxBytes: this.#maxBytes,
      scope: `${this.#scope}:${name}`,
    });
  }

  debug(msg, data) {
    this.#write('debug', msg, data);
  }
  info(msg, data) {
    this.#write('info', msg, data);
  }
  warn(msg, data) {
    this.#write('warn', msg, data);
  }
  error(msg, data) {
    this.#write('error', msg, data);
  }

  #append(file, line) {
    const path = join(this.#dir, file);
    try {
      if (statSync(path).size > this.#maxBytes) {
        renameSync(path, `${path}.1`);
      }
    } catch {}
    appendFileSync(path, line + '\n');
  }

  #write(level, msg, data) {
    if (LEVELS[level] < this.#minLevel) return;
    const ts = new Date().toISOString();
    const clean = redact(data);
    const entry = { ts, level, scope: this.#scope, msg, ...(clean !== undefined ? { data: clean } : {}) };
    const line = JSON.stringify(entry);

    try {
      mkdirSync(this.#dir, { recursive: true });
      this.#append('bot.log', line);
      if (LEVELS[level] >= LEVELS.warn) this.#append('error.log', line);
    } catch {
      // filesystem gagal: tetap tampilkan ke stdout
    }

    const tail = clean !== undefined ? ' ' + JSON.stringify(clean).slice(0, 400) : '';
    const stream = LEVELS[level] >= LEVELS.warn ? process.stderr : process.stdout;
    stream.write(`[${ts}] ${level.toUpperCase()} ${this.#scope}: ${msg}${tail}\n`);
  }
}

export const logger = new Logger();
