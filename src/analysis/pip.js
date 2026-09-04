const PIP_RULES = {
  XAUUSDT: { pipSize: 0.01, decimals: 2 },
  XAUUSD: { pipSize: 0.01, decimals: 2 },
};

function getPipConfig(symbol) {
  if (!symbol) return { pipSize: 0.01, decimals: 2 };
  const upper = String(symbol).toUpperCase();
  if (PIP_RULES[upper]) return PIP_RULES[upper];
  return { pipSize: 0.01, decimals: 2 };
}

export function priceToPips({ symbol, price, reference } = {}) {
  const cfg = getPipConfig(symbol);
  const ref = Number.isFinite(reference) ? reference : price;
  const diff = price - ref;
  const pips = diff / cfg.pipSize;
  return Number(pips.toFixed(1));
}

export function distanceToPips({ symbol, price, level } = {}) {
  const cfg = getPipConfig(symbol);
  const distance = Math.abs(price - level);
  const pips = distance / cfg.pipSize;
  return Number(pips.toFixed(1));
}

export function calcPipScore({ symbol, price, zones = [], volume = 0, atr = 0 } = {}) {
  if (!Number.isFinite(price) || !Array.isArray(zones) || zones.length === 0) {
    return { score: 0, label: 'NO_SCORE', nearest: null };
  }

  const cfg = getPipConfig(symbol);
  const nearest = zones
    .map((zone) => ({
      ...zone,
      distancePips: distanceToPips({ symbol, price, level: zone.price }),
    }))
    .sort((a, b) => a.distancePips - b.distancePips)[0];

  if (!nearest) {
    return { score: 0, label: 'NO_SCORE', nearest: null };
  }

  let score = 0;
  if (nearest.distancePips <= 5) score += 40;
  else if (nearest.distancePips <= 15) score += 25;
  else if (nearest.distancePips <= 30) score += 10;

  score += Math.min(30, nearest.methods?.length * 10 || 0);

  if (volume > 0) score += 15;

  if (atr > 0 && nearest.distancePips <= atr / cfg.pipSize) score += 15;

  score = Math.min(100, Math.max(0, score));

  let label = 'LOW';
  if (score >= 75) label = 'STRONG';
  else if (score >= 50) label = 'MEDIUM';

  return {
    score,
    label,
    nearest: {
      price: nearest.price,
      type: nearest.type,
      distancePips: nearest.distancePips,
      methods: nearest.methods,
      strength: nearest.strength,
    },
  };
}
