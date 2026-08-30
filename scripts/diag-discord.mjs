import 'dotenv/config';
import { Client, GatewayIntentBits } from 'discord.js';

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async (c) => {
  console.log('login:', c.user.tag);
  console.log('jumlah guild di cache:', c.guilds.cache.size);
  for (const g of c.guilds.cache.values()) {
    console.log('guild:', g.name, g.id, 'systemChannelId:', g.systemChannelId);
    const channels = await g.channels.fetch().catch((e) => {
      console.log('channels.fetch gagal:', e.message);
      return null;
    });
    if (channels) {
      const text = channels.filter((ch) => ch.isTextBased());
      console.log('channel teks:', text.map((ch) => `${ch.name} (${ch.id}) viewable=${ch.viewable}`).join(', ') || 'kosong');
    }
  }
  if (c.guilds.cache.size === 0) {
    console.log('BOT TIDAK TERGABUNG DI GUILD MANA PUN — invite bot dulu (OAuth2 URL Generator, scope bot).');
  }
  client.destroy();
  process.exit(0);
});

await client.login(process.env.DISCORD_TOKEN);
