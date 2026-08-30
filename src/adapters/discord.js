import { Client, GatewayIntentBits, Events, SlashCommandBuilder, REST, Routes } from 'discord.js';
import { logger } from '../core/logger.js';
import { retry } from '../core/retry.js';

const log = logger.scope('discord');

export class DiscordAdapter {
  name = 'discord';

  /** @type {import('../core/engine.js').Engine} */
  #engine;
  #client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });
  #alertChannelId = null;

  constructor(engine) {
    this.#engine = engine;

    this.#client.once(Events.ClientReady, (c) => {
      log.info('login berhasil', { tag: c.user.tag });
      this.#engine.emit('discord:ready', { tag: c.user.tag });
      this.#registerSlashCommands().catch((err) =>
        log.error('registrasi slash command gagal', { error: err?.message ?? String(err) }),
      );
      this.#resolveAlertChannel().catch((err) =>
        log.error('resolusi channel alert gagal', { error: err?.message ?? String(err) }),
      );
    });

    this.#client.on(Events.MessageCreate, (message) => {
      if (message.author.bot) return;
      this.#engine.emit('discord:message', {
        guildId: message.guildId,
        channelId: message.channelId,
        author: message.author.username,
        content: message.content,
      });
    });

    this.#client.on(Events.InteractionCreate, async (interaction) => {
      if (!interaction.isChatInputCommand()) return;
      await this.#handleSlashCommand(interaction);
    });

    this.#client.on(Events.Error, (err) => {
      log.error('client error', { error: err?.message ?? String(err), stack: err?.stack });
    });

    this.#engine.on('discord:reply', ({ channelId, content }) => {
      this.sendChannelMessage(channelId, content).catch((err) =>
        log.error('balasan gagal dikirim', { channelId, error: err?.message ?? String(err) }),
      );
    });

    this.#engine.on('discord:notify', (payload) => {
      this.#sendAlert(payload);
    });
  }

  async #registerSlashCommands() {
    const commands = [
      new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Cek apakah Muna aktif'),
      new SlashCommandBuilder()
        .setName('sr')
        .setDescription('Tampilkan Support/Resistance levels')
        .addStringOption((option) => option.setName('ticker').setDescription('Symbol, misal BTCUSDT').setRequired(true)),
      new SlashCommandBuilder()
        .setName('pricelevel')
        .setDescription('Tampilkan detailed price level analysis'),
      new SlashCommandBuilder()
        .setName('history')
        .setDescription('Lihat historical signal')
        .addStringOption((option) => option.setName('timestamp').setDescription('Timestamp, misal 2024-01-15 14:30').setRequired(true)),
      new SlashCommandBuilder()
        .setName('risk')
        .setDescription('Analisis risk untuk potential trade')
        .addStringOption((option) => option.setName('ticker').setDescription('Symbol, misal BTCUSDT').setRequired(true))
        .addStringOption((option) => option.setName('direction').setDescription('long atau short').setRequired(true))
        .addNumberOption((option) => option.setName('entry').setDescription('Entry price').setRequired(true)),
    ];

    const guildId = this.#engine.config.discordGuildId;
    if (!guildId) {
      log.warn('registrasi slash command dilewati: DISCORD_GUILD_ID kosong');
      return;
    }

    const rest = new REST().setToken(this.#engine.config.discordToken);
    await rest.put(Routes.applicationGuildCommands(this.#engine.config.discordClientId, guildId), {
      body: commands.map((cmd) => cmd.toJSON()),
    });
    log.info('slash command terdaftar', { guildId, commands: commands.map((cmd) => cmd.name) });
  }

  async #handleSlashCommand(interaction) {
    const start = Date.now();
    const commandName = interaction.commandName;
    const handler = this.#engine.commands.get(commandName);
    if (!handler) {
      await interaction.reply({ content: 'Command tidak dikenali.', ephemeral: true });
      return;
    }

    try {
      const args = interaction.options.data.map((opt) => opt.value);
      const reply = await handler(this.#engine, ...args);
      log.info('slash command', {
        name: commandName,
        channelId: interaction.channelId,
        author: interaction.user.username,
        ok: true,
        latencyMs: Date.now() - start,
      });
      await interaction.reply(reply ?? 'OK');
    } catch (err) {
      log.error('slash command gagal', {
        name: commandName,
        channelId: interaction.channelId,
        author: interaction.user.username,
        ok: false,
        latencyMs: Date.now() - start,
        error: err?.message ?? String(err),
        stack: err?.stack,
      });
      await interaction.reply({
        content: 'Command gagal dijalankan. Error sudah dicatat di log engine.',
        ephemeral: true,
      });
    }
  }

  async #resolveAlertChannel() {
    if (this.#alertChannelId) return this.#alertChannelId;
    const configured = this.#engine.config.discordAlertChannelId;
    if (configured) {
      this.#alertChannelId = configured;
      return configured;
    }
    const guildId = this.#engine.config.discordGuildId;
    const guild = guildId
      ? this.#client.guilds.cache.get(guildId) ??
        (await this.#client.guilds.fetch(guildId).catch(() => null))
      : this.#client.guilds.cache.first();
    if (!guild) {
      log.warn('tidak ada guild tersedia untuk resolusi channel alert', {
        configuredGuildId: guildId,
        hint: 'Invite bot ke server (OAuth2 URL Generator) atau isi DISCORD_ALERT_CHANNEL_ID.',
      });
      return null;
    }

    let channels = guild.channels.cache;
    if (channels.size === 0) {
      channels = await guild.channels.fetch().catch(() => channels);
    }
    const channel =
      channels.get(guild.systemChannelId ?? '') ??
      channels.find((ch) => ch.isTextBased() && ch.viewable);
    if (!channel) {
      log.warn('tidak ada channel teks yang bisa dipakai', { guild: guild.name });
      return null;
    }

    this.#alertChannelId = channel.id;
    log.info('channel alert default terpilih', { channel: `#${channel.name}`, channelId: channel.id });
    return channel.id;
  }

  async #sendAlert(payload) {
    const start = Date.now();
    const channelId = payload.channelId ?? (await this.#resolveAlertChannel());
    if (!channelId) {
      log.warn('alert dilewati: channelId tidak tersedia', { symbol: payload.symbol });
      return;
    }
    const content =
      payload.content ?? `[TV] ${payload.symbol} (${payload.interval}): ${payload.message}`;
    try {
      await this.sendChannelMessage(channelId, content);
      log.info('alert terkirim', {
        channelId,
        latencyMs: Date.now() - start,
        symbol: payload.symbol,
      });
    } catch (err) {
      log.error('alert gagal dikirim', {
        channelId,
        latencyMs: Date.now() - start,
        symbol: payload.symbol,
        error: err?.message ?? String(err),
      });
    }
  }

  async start() {
    await this.#client.login(this.#engine.config.discordToken);
  }

  async stop() {
    await this.#client.destroy();
  }

  async sendChannelMessage(channelId, content) {
    return retry(async () => {
      const channel = await this.#client.channels.fetch(channelId);
      return channel.send(content);
    }, { attempts: 3, baseDelayMs: 1000 });
  }
}
