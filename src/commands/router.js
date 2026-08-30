import { logger } from '../core/logger.js';

const log = logger.scope('router');
const PREFIX = '!';

export async function routeMessage(engine, { channelId, author, content }) {
  const prefix = engine.config.commandPrefix ?? PREFIX;
  if (!content?.startsWith(prefix)) return null;

  const [name, ...args] = content.slice(prefix.length).trim().split(/\s+/);
  const handler = engine.commands.get(name);
  if (!handler) {
    log.debug('command tidak dikenal', { name, channelId, author });
    return null;
  }

  const start = Date.now();
  try {
    const reply = await handler(engine, ...args);
    log.info('command', {
      name,
      args,
      channelId,
      author,
      ok: true,
      latencyMs: Date.now() - start,
    });
    if (reply) {
      engine.emit('discord:reply', { channelId, content: reply });
    }
    return reply;
  } catch (err) {
    log.error('command gagal', {
      name,
      args,
      channelId,
      author,
      ok: false,
      latencyMs: Date.now() - start,
      error: err?.message ?? String(err),
      stack: err?.stack,
    });
    engine.emit('discord:reply', {
      channelId,
      content: 'Command gagal dijalankan. Error sudah dicatat di log engine.',
    });
    return null;
  }
}
