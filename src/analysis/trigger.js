export function findNearestLevels({ price = 0, zones = [] } = {}) {
  if (!Number.isFinite(price) || !Array.isArray(zones) || zones.length === 0) {
    return { resistance: null, support: null };
  }

  const above = zones
    .filter((zone) => zone.price > price)
    .sort((a, b) => a.price - b.price);

  const below = zones
    .filter((zone) => zone.price < price)
    .sort((a, b) => b.price - a.price);

  const resistance = above[0] || null;
  const support = below[0] || null;

  return {
    resistance: resistance
      ? { ...resistance, distancePercent: ((resistance.price - price) / price) * 100 }
      : null,
    support: support
      ? { ...support, distancePercent: ((support.price - price) / price) * 100 }
      : null,
  };
}

export function checkProximity({ price = 0, zones = [], thresholdPercent = 0.25 } = {}) {
  if (!Number.isFinite(price) || !Array.isArray(zones) || zones.length === 0 || thresholdPercent <= 0) {
    return { triggered: false, level: null };
  }

  for (const zone of zones) {
    const distancePercent = Math.abs(zone.price - price) / price * 100;
    if (distancePercent <= thresholdPercent) {
      return {
        triggered: true,
        level: {
          ...zone,
          distancePercent,
          direction: zone.price > price ? 'above' : 'below',
        },
      };
    }
  }

  return { triggered: false, level: null };
}
