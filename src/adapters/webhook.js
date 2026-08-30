import express from 'express';
import { logger } from '../core/logger.js';
import { AlertRepository } from '../db/repositories/alert.repository.js';
import { validateTvAlert } from '../core/schemas.js';
import { sanitizePayload } from '../core/sanitize.js';

const log = logger.scope('webhook');

export class TvWebhookServer {
  #app = null;
  #server = null;
  #onAlert = null;

  constructor(onAlert) {
    this.#onAlert = onAlert;
  }

  start(port, secret, defaultSymbol) {
    this.#app = express();
    this.#app.use(express.json({ type: 'application/json', limit: '1mb' }));

    this.#app.use((req, res, next) => {
      const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
      if (!this.#rateLimit(ip)) {
        log.warn('webhook rate limited', { ip });
        res.status(429).json({ error: 'too many requests' });
        return;
      }
      next();
    });

    this.#app.get('/health', (req, res) => {
      res.json({ status: 'ok', uptime: process.uptime() });
    });

    this.#app.get('/metrics', (req, res) => {
      res.json({
        rateLimits: Object.fromEntries(this.#rateLimits),
      });
    });

    this.#app.post('/webhook/tv', (req, res) => {
      if (req.headers['x-tv-secret'] !== secret) {
        log.warn('webhook ditolak: secret tidak valid', {
          hint: 'Pastikan TradingView mengirim header x-tv-secret sesuai TV_WEBHOOK_SECRET.',
        });
        res.status(401).json({ error: 'unauthorized' });
        return;
      }

      let data = req.body ?? {};
      data = sanitizePayload(data);

      if (!data.symbol) {
        data.symbol = defaultSymbol;
      }

      let validated;
      try {
        validated = validateTvAlert(data);
      } catch (err) {
        log.warn('payload webhook tidak valid', { error: err?.message, issues: err?.issues });
        res.status(400).json({ error: 'bad request', details: err?.issues });
        return;
      }

      log.info('alert diterima', {
        source: 'webhook',
        symbol: validated.symbol,
        interval: validated.interval,
        message: validated.message ?? '(tanpa pesan)',
      });
      try {
        AlertRepository.insert({
          symbol: validated.symbol,
          interval: validated.interval,
          price: validated.price ?? null,
          message: validated.message ?? '(tanpa pesan)',
          direction: validated.direction ?? null,
          confidence: validated.confidence ?? null,
          source: 'webhook',
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        log.error('gagal simpan alert ke db', { error: err?.message ?? String(err) });
      }
      this.#onAlert({
        symbol: validated.symbol,
        interval: validated.interval,
        message: validated.message ?? '(tanpa pesan)',
        at: new Date().toISOString(),
      });
      res.status(200).json({ ok: true });
    });

    this.#server = this.#app.listen(port, () => {
      log.info('webhook server siap', { url: `http://localhost:${port}/webhook/tv` });
    });
  }

  #rateLimits = new Map();
  #rateLimit(ip) {
    const now = Date.now();
    const hits = this.#rateLimits.get(ip) ?? [];
    const filtered = hits.filter((t) => now - t < 60_000);
    filtered.push(now);
    this.#rateLimits.set(ip, filtered);
    return filtered.length <= 100;
  }

  get listening() {
    return this.#server?.listening ?? false;
  }

  get address() {
    return this.#server?.address();
  }

  async stop() {
    if (this.#server) await new Promise((resolve) => this.#server.close(resolve));
    log.info('webhook server berhenti');
  }
}
