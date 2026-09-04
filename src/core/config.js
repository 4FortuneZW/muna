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
    tvWebhookPublicUrl: process.env.TV_WEBHOOK_PUBLIC_URL || null,
    tvChartSymbol: process.env.TV_CHART_SYMBOL ?? 'BTCUSDT',
    tvChartInterval: process.env.TV_CHART_INTERVAL ?? '15',
    srWatchlist: (process.env.SR_WATCHLIST || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    srScanIntervalMs: Number(process.env.SR_SCAN_INTERVAL_MS ?? 30_000),
    srCooldownMs: Number(process.env.SR_COOLDOWN_MS || 180_000),
    srMinStrength: Number(process.env.SR_MIN_STRENGTH || 3),
    srXauDiscordChannelId: process.env.SR_XAU_DISCORD_CHANNEL_ID || null,
    commandPrefix: process.env.COMMAND_PREFIX ?? '!',
    logLevel: process.env.LOG_LEVEL ?? 'info',
  };

  log.info('config dimuat', {
    discordGuildId: cfg.discordGuildId,
    discordAlertChannelId: cfg.discordAlertChannelId,
    tvWebhookPort: cfg.tvWebhookPort,
    tvWebhookPublicUrl: cfg.tvWebhookPublicUrl,
    tvChartSymbol: cfg.tvChartSymbol,
    tvChartInterval: cfg.tvChartInterval,
    srWatchlist: cfg.srWatchlist,
    srScanIntervalMs: cfg.srScanIntervalMs,
    srCooldownMs: cfg.srCooldownMs,
    srMinStrength: cfg.srMinStrength,
    srXauDiscordChannelId: cfg.srXauDiscordChannelId,
    commandPrefix: cfg.commandPrefix,
    logLevel: cfg.logLevel,
  });
  return cfg;
}
