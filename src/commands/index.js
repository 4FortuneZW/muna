export const commands = {
  ping: async () => 'Pong! Muna aktif.',
  chart: async (engine) => {
    engine.emit('tv:chart:request');
    return `Minta update chart ${engine.config.tvChartSymbol} dikirim.`;
  },
  testalert: async (engine) => {
    const payload = {
      symbol: engine.config.tvChartSymbol,
      interval: engine.config.tvChartInterval,
      message: 'Ini adalah test alert otomatis dari Muna ke Discord.',
      at: new Date().toISOString(),
    };
    engine.emit('discord:notify', payload);
    return 'Test alert Discord sudah dikirim.';
  },
  srscan: async (engine) => {
    engine.emit('tv:chart:request');
    return `Meminta scan S/R untuk ${engine.config.tvChartSymbol}.`;
  },
  srwatchlist: async (engine) => {
    const watchlist = engine.config.srWatchlist;
    if (!watchlist || watchlist.length === 0) {
      return 'Watchlist S/R kosong.';
    }
    return `Watchlist S/R aktif: ${watchlist.join(', ')}`;
  },
  sron: async (engine) => {
    engine.emit('scanner:start');
    return 'Scanner S/R diaktifkan.';
  },
  sroff: async (engine) => {
    engine.emit('scanner:stop');
    return 'Scanner S/R dinonaktifkan.';
  },
};
