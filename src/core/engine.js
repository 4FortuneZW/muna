import { EventEmitter } from 'node:events';
import { logger } from './logger.js';
import { DataBuffer } from './data-buffer.js';

/**
 * Muna Development Trade: event bus + command registry.
 * Adapter TIDAK saling impor; semua komunikasi lewat engine.emit/on.
 * Event: discord:ready, discord:message, tv:alert, tv:chart:update
 */
export class Engine extends EventEmitter {
  #adapters = [];
  #commands = new Map();
  #eventCounts = new Map();
  #log;
  #dataBuffer;

  constructor(config, log = logger) {
    super();
    this.config = config;
    this.#log = log.scope('engine');
    this.#dataBuffer = new DataBuffer();
  }

  get dataBuffer() {
    return this.#dataBuffer;
  }

  registerAdapter(adapter) {
    this.#adapters.push(adapter);
    this.#log.debug('adapter terdaftar', { name: adapter.name });
  }

  registerCommand(name, handler) {
    this.#commands.set(name, handler);
    this.#log.debug('command terdaftar', { name });
  }

  get commands() {
    return this.#commands;
  }

  get stats() {
    const events = Object.fromEntries(this.#eventCounts);
    const bootedAt = this.bootedAt ?? null;
    return { bootedAt, events };
  }

  /**
   * Safe emit: satu listener yang error TIDAK menjatuhkan bot.
   * Error dicatat terstruktur (event, payload, stack) untuk evaluasi.
   */
  emit(event, ...args) {
    this.#eventCounts.set(event, (this.#eventCounts.get(event) ?? 0) + 1);
    this.#log.debug('event', { event, args: args.length });

    const listeners = this.rawListeners(event);
    if (listeners.length === 0) {
      if (event === 'error') {
        const err = args[0];
        this.#log.error('event error tanpa listener', {
          error: err?.message ?? String(err),
          stack: err?.stack,
        });
      }
      return false;
    }

    for (const fn of listeners) {
      try {
        const result = fn.apply(this, args);
        if (result && typeof result.catch === 'function') {
          result.catch((err) => {
            this.#log.error('async listener gagal', {
              event,
              error: err?.message ?? String(err),
              stack: err?.stack,
              payload: args[0],
            });
          });
        }
      } catch (err) {
        this.#log.error('listener gagal', {
          event,
          error: err?.message ?? String(err),
          stack: err?.stack,
          payload: args[0],
        });
      }
    }
    return true;
  }

  async boot() {
    for (const adapter of this.#adapters) {
      try {
        await adapter.start();
      } catch (err) {
        this.#log.error('adapter gagal start', {
          adapter: adapter.name,
          error: err?.message ?? String(err),
          stack: err?.stack,
        });
        throw err;
      }
    }
    this.bootedAt = new Date().toISOString();
    this.emit('engine:ready', { adapters: this.#adapters.map((a) => a.name) });
  }

  async shutdown() {
    this.#log.info('stats shutdown', { ...this.stats, uptime: this.bootedAt ? Date.now() - Date.parse(this.bootedAt) : 0 });
    for (const adapter of this.#adapters) {
      try {
        await adapter.stop?.();
      } catch (err) {
        this.#log.error('adapter gagal stop', { adapter: adapter.name, error: err?.message ?? String(err) });
      }
    }
  }
}
