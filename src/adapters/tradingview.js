import { logger } from '../core/logger.js';
import { TvWebhookServer } from './webhook.js';

const log = logger.scope('tradingview');

export class TradingViewAdapter {
  name = 'tradingview';

  /** @type {import('../core/engine.js').Engine} */
  #engine;
  #timer = null;
  #webhook = null;

  constructor(engine) {
    this.#engine = engine;

    engine.on('tv:chart:request', () => this.requestChartUpdate());

    engine.on('tv:alert', (alert) => {
      log.info('alert diterima', {
        source: 'internal',
        symbol: alert.symbol,
        interval: alert.interval,
        message: alert.message,
      });
      this.#engine.emit('discord:notify', {
        symbol: alert.symbol,
        interval: alert.interval ?? this.#engine.config.tvChartInterval,
        message: alert.message,
        at: alert.at,
      });
    });
  }

  async start() {
    const { tvChartSymbol, tvChartInterval, tvWebhookPort, tvWebhookSecret } = this.#engine.config;
    log.info('automasi aktif', { symbol: tvChartSymbol, interval: tvChartInterval });

    this.#webhook = new TvWebhookServer((alert) => {
      this.#engine.dataBuffer.add(alert.symbol, {
        price: alert.price,
        interval: alert.interval,
        message: alert.message,
        at: alert.at,
      });
      this.#engine.emit('tv:alert', alert);
    });
    await this.#webhook.start(tvWebhookPort, tvWebhookSecret, tvChartSymbol);

    this.#timer = setInterval(() => {
      this.#engine.emit('tv:chart:update', {
        symbol: tvChartSymbol,
        interval: tvChartInterval,
        at: new Date().toISOString(),
      });
    }, 60_000);
  }

  get webhookPort() {
    return this.#webhook?.listening
      ? (this.#webhook.address?.port ?? this.#engine.config.tvWebhookPort)
      : this.#engine.config.tvWebhookPort;
  }

  async stop() {
    if (this.#timer) clearInterval(this.#timer);
    if (this.#webhook) await this.#webhook.stop();
    log.info('adapter berhenti');
  }

  requestChartUpdate() {
    log.info('permintaan update chart', {
      symbol: this.#engine.config.tvChartSymbol,
      interval: this.#engine.config.tvChartInterval,
    });
    this.#engine.emit('tv:chart:update', {
      symbol: this.#engine.config.tvChartSymbol,
      interval: this.#engine.config.tvChartInterval,
      at: new Date().toISOString(),
    });
  }
}
