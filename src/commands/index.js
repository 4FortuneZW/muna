export const commands = {
  ping: async () => 'Pong! Muna aktif.',
  chart: async (engine) => {
    engine.emit('tv:chart:request');
    return `Minta update chart ${engine.config.tvChartSymbol} dikirim.`;
  },
};
