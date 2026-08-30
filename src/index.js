import 'dotenv/config';
import { validateConfig } from './core/config.js';
import { logger } from './core/logger.js';
import { Engine } from './core/engine.js';
import { DiscordAdapter } from './adapters/discord.js';
import { TradingViewAdapter } from './adapters/tradingview.js';
import { commands } from './commands/index.js';
import { routeMessage } from './commands/router.js';
import { initDatabase, closeDatabase } from './db/index.js';

const config = validateConfig();
initDatabase(config.databasePath);

const engine = new Engine(config);

for (const [name, handler] of Object.entries(commands)) {
  engine.registerCommand(name, handler);
}

engine.registerAdapter(new DiscordAdapter(engine));
engine.registerAdapter(new TradingViewAdapter(engine));

engine.on('discord:message', (msg) => {
  routeMessage(engine, msg);
});

engine.on('engine:ready', ({ adapters }) => {
  logger.scope('engine').info('engine siap', { adapters });
});

engine.boot();

const shutdown = async (signal) => {
  logger.scope('engine').info('shutdown dimulai', { signal });
  await engine.shutdown();
  closeDatabase();
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  logger.scope('process').error('uncaughtException', { error: err?.message, stack: err?.stack });
});
process.on('unhandledRejection', (err) => {
  logger.scope('process').error('unhandledRejection', {
    error: err?.message ?? String(err),
    stack: err?.stack,
  });
});
