import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const htmlPath = join(__dirname, '..', 'charts', 'test-chart.html');
const outputPath = join(__dirname, '..', 'charts', 'btcusd-5m-chart.png');

async function test() {
  console.log('Launching Chromium...');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  await page.setViewportSize({ width: 850, height: 600 });
  
  console.log('Loading chart page:', htmlPath);
  
  // Use file:// URL so relative script paths work
  await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle' });
  
  // Capture console logs
  page.on('console', msg => {
    const text = msg.text();
    console.log(`[${msg.type()}] ${text}`);
  });
  
  page.on('pageerror', err => {
    console.error('Page error:', err.message);
  });
  
  // Wait for real data to load from Binance API
  console.log('Waiting for real market data from Binance...');
  await page.waitForFunction(() => {
    return window.chartConfig && 
           window.chartConfig.getDataSource() === 'Binance API (real-time)' &&
           window.chartConfig.getLastCandle() !== null;
  }, { timeout: 30000 });
  
  // Wait a bit for chart to render
  await page.waitForTimeout(2000);
  
  // Get chart info
  const info = await page.evaluate(async () => {
    const config = window.chartConfig;
    const lastCandle = config?.getLastCandle?.();
    const currentPriceEl = document.getElementById('price')?.textContent;
    
    return {
      symbol: document.getElementById('symbol')?.textContent || 'unknown',
      interval: document.getElementById('interval')?.textContent || 'unknown',
      currentPrice: currentPriceEl || '--',
      dataSource: config?.getDataSource?.() || 'unknown',
      lastCandle: lastCandle ? {
        time: lastCandle.time,
        open: lastCandle.open.toFixed(2),
        high: lastCandle.high.toFixed(2),
        low: lastCandle.low.toFixed(2),
        close: lastCandle.close.toFixed(2),
        volume: lastCandle.volume ? lastCandle.volume.toFixed(2) : 'N/A'
      } : null,
      timestamp: document.getElementById('timestamp')?.textContent || '--'
    };
  });
  
  console.log('Chart info:', JSON.stringify(info, null, 2));
  
  // Validate real data
  const currentPrice = parseFloat(info.currentPrice);
  const isValidPrice = currentPrice > 50000 && currentPrice < 200000; // BTC should be in this range
  
  if (isValidPrice) {
    console.log(`✅ Price validation passed: ${currentPrice} is within realistic BTC range`);
  } else {
    console.error(`❌ Price validation failed: ${currentPrice} is outside realistic BTC range`);
    process.exitCode = 1;
  }

  const dataSource = info.dataSource;
  if (dataSource !== 'Binance API (real-time)') {
    console.error(`❌ Data source validation failed: expected "Binance API (real-time)", got "${dataSource}"`);
    process.exitCode = 1;
  } else {
    console.log(`✅ Data source validation passed: using real Binance API data`);
  }
  
  console.log('Taking screenshot...');
  await page.screenshot({ path: outputPath, type: 'png' });
  
  // Verify file was created
  const stats = await import('node:fs').then(fs => fs.statSync(outputPath));
  console.log(`Screenshot saved: ${outputPath}`);
  console.log(`File size: ${stats.size} bytes`);
  
  await browser.close();
  console.log('Test completed successfully!');
}

test().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
