export function calcVolumeProfile(klines = [], buckets = 12) {
  if (!Array.isArray(klines) || klines.length < 5 || buckets <= 0) return [];

  const highs = klines.map((k) => k.high);
  const lows = klines.map((k) => k.low);
  const min = Math.min(...lows);
  const max = Math.max(...highs);
  const range = max - min;
  if (range <= 0) return [];

  const bucketSize = range / buckets;
  const map = new Map();

  for (const k of klines) {
    const startBucket = Math.floor((k.low - min) / bucketSize);
    const endBucket = Math.min(buckets - 1, Math.floor((k.high - min) / bucketSize));
    for (let b = startBucket; b <= endBucket; b++) {
      map.set(b, (map.get(b) || 0) + k.volume);
    }
  }

  const sorted = Array.from(map.entries())
    .map(([bucket, volume]) => ({
      bucket,
      price: min + bucket * bucketSize + bucketSize / 2,
      volume,
    }))
    .sort((a, b) => b.volume - a.volume);

  const total = sorted.reduce((sum, item) => sum + item.volume, 0);
  if (total <= 0) return [];

  const poc = sorted[0];
  let cumulative = poc.volume;
  const valueArea = [poc];
  let idx = 1;

  while (cumulative < total * 0.7 && idx < sorted.length) {
    valueArea.push(sorted[idx]);
    cumulative += sorted[idx].volume;
    idx += 1;
  }

  const prices = valueArea.map((item) => item.price).sort((a, b) => a - b);
  const vah = prices[prices.length - 1];
  const val = prices[0];

  return [
    { price: poc.price, type: 'poc', method: 'volume', strength: 3 },
    { price: vah, type: 'resistance', method: 'volume', label: 'VAH', strength: 2 },
    { price: val, type: 'support', method: 'volume', label: 'VAL', strength: 2 },
  ];
}
