import { generateChartImage } from '../utils/chart-generator.js';

export const commands = {
  ping: async () => 'Pong! Muna aktif.',
  chart: async (engine) => {
    engine.emit('tv:chart:request');
    const symbol = engine.config.tvChartSymbol || 'BTCUSDT';
    const interval = engine.config.tvChartInterval || '15';
    const window = engine.config.tvChartWindow || 200;
    const path = await generateChartImage(symbol, interval, {
      timezone: engine.config.tvChartTimezone || 'Asia/Jakarta',
      window,
      limit: window,
    });
    const priceText = await getBinancePriceText(symbol);
    return {
      content: `**Chart ${symbol} (${interval})**\nWindow: ${window} candles |Timezone: WIB (UTC+7)\n${priceText}`,
      files: [{ attachment: path }],
    };
  },
  status: async (engine) => {
    const uptime = engine.bootedAt ? Math.floor((Date.now() - Date.parse(engine.bootedAt)) / 1000) : 0;
    const mins = Math.floor(uptime / 60);
    const secs = uptime % 60;
    return {
      content: `**Muna Status**\nSymbol: ${engine.config.tvChartSymbol}\nInterval: ${engine.config.tvChartInterval}\nUptime: ${mins}m ${secs}s\nWebhook: http://localhost:${engine.config.tvWebhookPort}/webhook/tv`,
    };
  },
  price: async (engine) => {
    const symbol = engine.config.tvChartSymbol || 'BTCUSDT';
    return { content: await getBinancePriceText(symbol) };
  },
  help: async (engine) => ({
    content: `**Muna Command Reference**

**1. /chart**
Menampilkan chart candlestick real-time dari Binance dengan parameter:
• symbol: Pair crypto, contoh \`BTCUSDT\`. Default: \`${engine.config.tvChartSymbol}\`
• interval: Resolusi candle, contoh \`1\`, \`15\`, \`60\`. Default: \`${engine.config.tvChartInterval}\`
• window: Jumlah candle yang ditampilkan. Default: \`${engine.config.tvChartWindow}\`
• timezone: Zona waktu untuk timestamp chart. Default: \`${engine.config.tvChartTimezone}\`

**2. /price**
Menampilkan harga real-time dari Binance:
• symbol: Pair crypto yang ingin dicek harga. Default: \`${engine.config.tvChartSymbol}\`

**3. /status**
Menampilkan status operasional bot:
• Menampilkan symbol, interval, window, timezone, dan webhook URL aktif

**4. /help**
Menampilkan dokumentasi semua tools dan parameter.

**5. /ping**
Pemeriksaan koneksi bot.

**Current Config**
• Symbol: \`${engine.config.tvChartSymbol}\`
• Interval: \`${engine.config.tvChartInterval}\`
• Window: \`${engine.config.tvChartWindow}\` candles
• Timezone: \`${engine.config.tvChartTimezone}\` (WIB / UTC+7)
• Webhook: \`http://localhost:${engine.config.tvWebhookPort}/webhook/tv\``,
  }),
};

async function getBinancePriceText(symbol) {
  const url = `https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`;
  const res = await fetch(url);
  if (!res.ok) {
    return `Gagal fetch harga Binance untuk ${symbol}: ${res.status} ${res.statusText}`;
  }
  const data = await res.json();
  const price = parseFloat(data.price);
  const formatted = price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `Harga ${symbol} (Binance): ${formatted}`;
}
