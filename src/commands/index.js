export const commands = {
  ping: async () => 'Pong! Muna aktif.',
  chart: async (engine) => {
    engine.emit('tv:chart:request');
    return `Minta update chart ${engine.config.tvChartSymbol} dikirim.`;
  },
  sr: async (engine, ticker) => {
    const { srCommand } = await import('./analysis.js');
    return srCommand(engine, ticker);
  },
  pricelevel: async (engine) => {
    const { pricelevelCommand } = await import('./analysis.js');
    return pricelevelCommand(engine);
  },
  history: async (engine, timestamp) => {
    const { historyCommand } = await import('./analysis.js');
    return historyCommand(engine, timestamp);
  },
  risk: async (engine, ticker, direction, entry) => {
    const { riskCommand } = await import('./analysis.js');
    return riskCommand(engine, ticker, direction, entry);
  },
};
