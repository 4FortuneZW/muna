import http from 'node:http';
import { logger } from '../core/logger.js';

const log = logger.scope('tradingview');

export class TradingViewAdapter {
  name = 'tradingview';

  /** @type {import('../core/engine.js').Engine} */
  #engine;
  #timer = null;
  #server = null;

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
      this.#engine.emit('discord:notify', alert);
    });
  }

  async start() {
    const { tvChartSymbol, tvChartInterval, tvWebhookPort, tvWebhookPublicUrl } = this.#engine.config;
    log.info('automation aktif', { symbol: tvChartSymbol, interval: tvChartInterval });

    this.#startWebhookServer(tvWebhookPort);

    if (tvWebhookPublicUrl) {
      log.info('webhook publik', {
        url: `${tvWebhookPublicUrl}/webhook/tv`,
        hint: 'Gunakan URL ini sebagai target TradingView/webhook.',
      });
    }

    this.#timer = setInterval(() => {
      this.#engine.emit('tv:chart:update', {
        symbol: tvChartSymbol,
        interval: tvChartInterval,
        at: new Date().toISOString(),
      });
    }, 60_000);
  }

  #startWebhookServer(port) {
    this.#server = http.createServer((req, res) => {
      this.#handleWebhook(req, res).catch((err) => {
        log.error('webhook error', { error: err?.message ?? String(err), stack: err?.stack });
        res.writeHead(500).end(JSON.stringify({ error: 'internal' }));
      });
    });
    this.#server.listen(port, () => {
      log.info('webhook server siap', { url: `http://localhost:${this.webhookPort}/webhook/tv` });
    });
  }

  get webhookPort() {
    return this.#server?.listening
      ? this.#server.address().port
      : this.#engine.config.tvWebhookPort;
  }

  async #handleWebhook(req, res) {
    if (req.method !== 'POST' || req.url !== '/webhook/tv') {
      log.warn('webhook path/method salah', { method: req.method, url: req.url });
      res.writeHead(404).end(JSON.stringify({ error: 'not found' }));
      return;
    }
    if (req.headers['x-tv-secret'] !== this.#engine.config.tvWebhookSecret) {
      log.warn('webhook ditolak: secret tidak valid', {
        hint: 'Pastikan TradingView mengirim header x-tv-secret sesuai TV_WEBHOOK_SECRET.',
      });
      res.writeHead(401).end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }

    let body = '';
    for await (const chunk of req) body += chunk;
    let data = {};
    try {
      data = JSON.parse(body || '{}');
    } catch {
      log.warn('body webhook bukan JSON valid', { bodyLength: body.length });
    }

    log.info('alert diterima', {
      source: 'webhook',
      symbol: data.symbol ?? this.#engine.config.tvChartSymbol,
      interval: data.interval ?? this.#engine.config.tvChartInterval,
      message: data.message ?? '(tanpa pesan)',
    });
    this.#engine.emit('tv:alert', {
      symbol: data.symbol ?? this.#engine.config.tvChartSymbol,
      interval: data.interval ?? this.#engine.config.tvChartInterval,
      message: data.message ?? '(tanpa pesan)',
      at: new Date().toISOString(),
    });
    res.writeHead(200).end(JSON.stringify({ ok: true }));
  }

  async stop() {
    if (this.#timer) clearInterval(this.#timer);
    if (this.#server) await new Promise((resolve) => this.#server.close(resolve));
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
