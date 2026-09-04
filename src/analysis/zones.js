/**
 * Gabungkan swing, pivot, dan volume profile menjadi zona Support/Resistance.
 *
 * - Setiap input diubah menjadi item zona dengan harga, tipe, metode, dan kekuatan.
 * - Item diurutkan berdasarkan harga, lalu dikluster jika jaraknya <= `tolerancePercent`.
 * - Kluster menggabungkan harga, tipe, metode, dan kekuatan.
 * - Hasil akhir diurutkan berdasarkan kekuatan tertinggi.
 */
export function buildZones({ swings = [], pivots = [], volumeLevels = [], tolerancePercent = 0.35 } = {}) {
  const items = [];

  for (const swing of swings) {
    items.push({ price: swing.price, type: swing.type === 'high' ? 'resistance' : 'support', methods: ['swing'], strength: swing.strength });
  }
  for (const pivot of pivots) {
    items.push({ price: pivot.price, type: pivot.type, methods: [pivot.method], strength: pivot.strength });
  }
  for (const level of volumeLevels) {
    items.push({ price: level.price, type: level.type, methods: [level.method], strength: level.strength });
  }

  const sorted = items.sort((a, b) => a.price - b.price);
  const zones = [];
  let cluster = null;

  for (const item of sorted) {
    if (!cluster) {
      cluster = { price: item.price, type: item.type, methods: new Set(item.methods), strength: item.strength, count: 1 };
      continue;
    }

    const distancePercent = Math.abs(item.price - cluster.price) / cluster.price * 100;
    if (distancePercent <= tolerancePercent) {
      cluster.price = (cluster.price * cluster.count + item.price) / (cluster.count + 1);
      cluster.type = chooseClusterType(cluster.type, item.type);
      for (const method of item.methods) cluster.methods.add(method);
      cluster.strength += item.strength;
      cluster.count += 1;
      continue;
    }

    zones.push({
      price: Number(cluster.price.toFixed(2)),
      type: cluster.type,
      strength: Math.min(10, cluster.strength),
      methods: Array.from(cluster.methods),
      source: 'cluster',
    });
    cluster = { price: item.price, type: item.type, methods: new Set(item.methods), strength: item.strength, count: 1 };
  }

  if (cluster) {
    zones.push({
      price: Number(cluster.price.toFixed(2)),
      type: cluster.type,
      strength: Math.min(10, cluster.strength),
      methods: Array.from(cluster.methods),
      source: 'cluster',
    });
  }

  return zones.sort((a, b) => b.strength - a.strength);
}

/**
 * Tentukan tipe zona untuk kluster yang memiliki metodologi berbeda.
 * - Jika sama, gunakan tipe tersebut.
 * - Jika berbeda, support lebih diutamakan daripada resistance, pivot paling rendah prioritas.
 */
function chooseClusterType(current, next) {
  if (current === next) return current;
  const rank = { support: 0, resistance: 1, pivot: 2 };
  return rank[current] <= rank[next] ? current : next;
}
