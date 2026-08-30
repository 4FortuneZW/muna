import { logger } from './logger.js';

const log = logger.scope('config');

export function validateConfig() {
  const required = ['DISCORD_TOKEN', 'DISCORD_CLIENT_ID'];
  const missing = required.filter((k) => !process.env[k] || process.env[k].trim() === '');

  if (missing.length > 0) {
    log.error('kredensial .env belum diisi', {
      missing,
      hint: 'Isi file .env (lihat .env.example) lalu jalankan ulang.',
    });
    process.exit(1);
  }

  const cfg = {
    discordToken: process.env.DISCORD_TOKEN,
    discordClientId: process.env.DISCORD_CLIENT_ID,
    discordGuildId: process.env.DISCORD_GUILD_ID || null,
    discordAlertChannelId: process.env.DISCORD_ALERT_CHANNEL_ID || null,
    tvWebhookSecret: process.env.TV_WEBHOOK_SECRET ?? 'dev-secret',
    tvWebhookPort: Number(process.env.TV_WEBHOOK_PORT ?? 8788),
    tvChartSymbol: process.env.TV_CHART_SYMBOL ?? 'BTCUSDT',
    tvChartInterval: process.env.TV_CHART_INTERVAL ?? '15',
    tvChartWindow: Number(process.env.TV_CHART_WINDOW ?? 200),
    tvChartTimezone: process.env.TV_CHART_TIMEZONE ?? 'Asia/Jakarta',
    commandPrefix: process.env.COMMAND_PREFIX ?? '!',
    logLevel: process.env.LOG_LEVEL ?? 'info',
    databasePath: process.env.DATABASE_PATH ?? ':memory:',
  };

  log.info('config dimuat', {
    discordGuildId: cfg.discordGuildId,
    discordAlertChannelId: cfg.discordAlertChannelId,
    tvWebhookPort: cfg.tvWebhookPort,
    tvChartSymbol: cfg.tvChartSymbol,
    tvChartInterval: cfg.tvChartInterval,
    commandPrefix: cfg.commandPrefix,
    logLevel: cfg.logLevel,
  });
  return cfg;
}
