import { logger } from '../core/logger.js';

const log = logger.scope('console');

/**
 * Adapter console untuk debugging.
 *
 * - Menerima event `tv:alert` dan menampilkan ringkasannya di console.
 * - Menerima event `tv:chart:update` dan mencatatnya di log.
 *
 * Cocok untuk development/testing agar alert terlihat tanpa Discord.
 */

export class ConsoleAdapter {
  name = 'console';

  #engine;

  constructor(engine) {
    this.#engine = engine;

    this.#engine.on('tv:alert', (alert) => {
      this.#logAlert(alert);
    });

    this.#engine.on('tv:chart:update', (update) => {
      log.info('chart update', {
        symbol: update.symbol,
        interval: update.interval,
        at: update.at,
      });
    });
  }

  async start() {
    log.info('console adapter aktif', {
      hint: 'Alert akan ditampilkan di console dan disimpan di logs/sr-alerts.log',
    });
  }

  async stop() {
    log.info('console adapter berhenti');
  }

  #logAlert(alert) {
    const line = `[ALERT] ${alert.symbol} ${alert.interval} | ${new Date(alert.at).toISOString()} | ${alert.message}`;
    console.log(line);
    log.info('alert detail', { symbol: alert.symbol, interval: alert.interval, message: alert.message, at: alert.at });
  }
}
