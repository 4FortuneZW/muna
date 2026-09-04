import 'dotenv/config';
import { validateConfig } from './core/config.js';
import { logger } from './core/logger.js';
import { Engine } from './core/engine.js';
import { DiscordAdapter } from './adapters/discord.js';
import { TradingViewAdapter } from './adapters/tradingview.js';
import { ConsoleAdapter } from './adapters/console.js';
import { Scanner } from './analysis/scanner.js';
import { commands } from './commands/index.js';
import { routeMessage } from './commands/router.js';
import { initDatabase, closeDatabase } from './db/index.js';

const config = validateConfig();
initDatabase(config.databasePath);

const engine = new Engine(config);
const log = logger.scope('app');

for (const [name, handler] of Object.entries(commands)) {
  engine.registerCommand(name, handler);
}

engine.registerAdapter(new DiscordAdapter(engine));
engine.registerAdapter(new TradingViewAdapter(engine));
engine.registerAdapter(new ConsoleAdapter(engine));

const scanner = new Scanner(engine, {
  intervalMs: config.srScanIntervalMs,
  watchlist: config.srWatchlist,
  xauTesting: config.srXauTesting,
  xauSymbol: config.srXauSymbol,
  xauDiscordChannelId: config.srXauDiscordChannelId,
  cooldownMs: config.srCooldownMs,
  srMinStrength: config.srMinStrength,
});
scanner.setWatchlist(config.srWatchlist.length > 0 ? config.srWatchlist : [config.tvChartSymbol]);
scanner.start();

engine.on('discord:message', (msg) => {
  routeMessage(engine, msg);
});

engine.on('sr:touch', (summary) => {
  const nearest = summary.nearest;
  const isXau = String(summary.symbol).toUpperCase().startsWith('XAU');
  const channelId = isXau ? config.srXauDiscordChannelId : null;

  const resistance = nearest?.resistance ? `R: ${nearest.resistance.price.toFixed(2)} (${nearest.resistance.distancePercent.toFixed(2)}%)` : 'R: -';
  const support = nearest?.support ? `S: ${nearest.support.price.toFixed(2)} (${nearest.support.distancePercent.toFixed(2)}%)` : 'S: -';
  const msg = `[SR TOUCH] ${summary.symbol} ${summary.interval} | harga ${summary.price.toFixed(2)} | ${resistance} | ${support}`;

  console.log(msg);
  log.info('sr touch', { symbol: summary.symbol, price: summary.price, nearest, at: summary.at, channelId });

  const embed = {
    title: `SR Alert - ${summary.symbol} (${summary.interval})`,
    color: isXau ? 0xffd700 : 0x26a69a,
    fields: [
      { name: 'Price', value: `$${summary.price.toFixed(2)}`, inline: true },
      { name: 'Nearest Resistance', value: nearest?.resistance ? `$${nearest.resistance.price.toFixed(2)} (${nearest.resistance.distancePercent.toFixed(2)}%)\nStrength: ${nearest.resistance.strength}` : '-', inline: true },
      { name: 'Nearest Support', value: nearest?.support ? `$${nearest.support.price.toFixed(2)} (${nearest.support.distancePercent.toFixed(2)}%)\nStrength: ${nearest.support.strength}` : '-', inline: true },
    ],
    footer: { text: `Trigger: Price approaching level | Source: Binance LTF` },
    timestamp: summary.at,
  };

  engine.emit('discord:notify', {
    symbol: summary.symbol,
    interval: summary.interval,
    message: msg,
    at: summary.at,
    channelId,
    embed,
  });
});

engine.on('sr:movement', (summary) => {
  const isXau = String(summary.symbol).toUpperCase().startsWith('XAU');
  const channelId = isXau ? config.srXauDiscordChannelId : null;

  const msg = `[XAU MOVEMENT] ${summary.symbol} ${summary.interval} | Price: ${summary.price.toFixed(2)} | Movement: ${summary.movementPips} pips | Trigger: ${summary.trigger} | Candles: ${summary.movementCandles} | Time: ${new Date(summary.at).toLocaleTimeString()}`;

  console.log(msg);
  log.info('sr movement', { symbol: summary.symbol, price: summary.price, movementPips: summary.movementPips, trigger: summary.trigger, movementCandles: summary.movementCandles, at: summary.at, channelId });

  const embed = {
    title: `XAU Movement - ${summary.symbol} (${summary.interval})`,
    color: 0xff4500,
    fields: [
      { name: 'Price', value: `$${summary.price.toFixed(2)}`, inline: true },
      { name: 'Movement', value: `${summary.movementPips} pips`, inline: true },
      { name: 'Trigger', value: summary.trigger, inline: true },
      { name: 'Candles', value: String(summary.movementCandles), inline: true },
    ],
    footer: { text: `Source: Binance PAXGUSDT` },
    timestamp: summary.at,
  };

  engine.emit('discord:notify', {
    symbol: summary.symbol,
    interval: summary.interval,
    message: msg,
    at: summary.at,
    channelId,
    embed,
  });
});

engine.on('scanner:start', () => {
  log.info('scanner start request');
});

engine.on('scanner:stop', () => {
  log.info('scanner stop request');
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
