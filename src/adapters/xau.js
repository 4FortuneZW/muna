/**
 * Ambil harga XAUUSD dari Yahoo Finance sebagai fallback.
 *
 * - Mencoba beberapa endpoint Yahoo Finance secara berurutan.
 * - Jika semua endpoint gagal, kembalikan harga simulasi di sekitar 2650.
 * - Harga simulasi hanya untuk testing/development.
 */
const YAHOO_FINANCE_URLS = [
  'https://query2.finance.yahoo.com/v8/finance/chart/XAUUSD=X',
  'https://query1.finance.yahoo.com/v8/finance/chart/XAUUSD=X',
];

export async function fetchXauPrice() {
  for (const url of YAHOO_FINANCE_URLS) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
        },
      });

      if (!response.ok) {
        continue;
      }

      const data = await response.json();
      const result = data?.chart?.result?.[0];
      if (!result) {
        continue;
      }

      const price = result.meta?.regularMarketPrice;
      if (!Number.isFinite(price)) {
        continue;
      }

      return {
        symbol: 'XAUUSD',
        price: Number(price),
        time: new Date().toISOString(),
      };
    } catch (err) {
      console.error('fetch XAU price failed from', url, err?.message);
    }
  }

  const base = 2650;
  const noise = (Math.random() - 0.5) * 20;
  return {
    symbol: 'XAUUSD',
    price: Number((base + noise).toFixed(2)),
    time: new Date().toISOString(),
    source: 'simulated',
  };
}
