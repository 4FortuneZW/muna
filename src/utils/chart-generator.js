import { chromium } from 'playwright';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHARTS_DIR = join(__dirname, '..', '..', 'charts');
const htmlPath = join(CHARTS_DIR, 'test-chart.html');
const REQUIRE_REAL_DATA = process.env.MUNA_CHART_REQUIRE_REAL_DATA === 'true';

export async function generateChartImage(symbol, interval, options = {}) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewportSize({ width: 850, height: 600 });
    const params = new URLSearchParams({
      symbol,
      interval,
      timezone: options.timezone || 'Asia/Jakarta',
    });
    if (options.window) params.set('window', String(options.window));
    if (options.limit) params.set('limit', String(options.limit));
    const url = `file://${htmlPath}?${params.toString()}`;
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => {
      return window.chartConfig && window.chartConfig.getLastCandle() !== null;
    }, { timeout: 30000 });
    
    // Sync with latest real-time price before capture
    await page.evaluate(() => window.chartConfig?.simulateRealtimeUpdate?.()).catch(() => {});
    await page.waitForTimeout(1000);

    if (REQUIRE_REAL_DATA) {
      const dataSource = await page.evaluate(() => window.chartConfig?.getDataSource?.()).catch(() => 'unknown');
      if (dataSource !== 'Binance API (real-time)') {
        throw new Error(`chart menggunakan data simulasi, bukan data asli Binance. sumber: ${dataSource}`);
      }
    }

    const outDir = mkdtempSync(join(tmpdir(), 'muna-chart-'));
    const outPath = join(outDir, `${symbol.toLowerCase()}-${interval}-chart.png`);
    await page.screenshot({ path: outPath, type: 'png' });

    const stats = await import('node:fs').then(fs => fs.statSync(outPath));
    if (stats.size < 500) {
      throw new Error('chart screenshot terlalu kecil');
    }
    return outPath;
  } finally {
    await browser.close();
  }
}
