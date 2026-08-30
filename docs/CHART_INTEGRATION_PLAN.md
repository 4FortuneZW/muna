# Muna Chart Integration — Major Plan

**Tujuan:** Mengintegrasikan fitur chart BTCUSD 5m ke Muna Discord bot menggunakan lightweight-charts + Playwright + Binance REST API, menggantikan placeholder `tv:chart:update` yang sebelumnya hanya emit event tanpa visualisasi.

**Dependencies terkonfirmasi:**
- Playwright + Chromium terinstall
- lightweight-charts terinstall
- Binance public API bekerja tanpa auth
- Pipeline chart → PNG sudah teruji: `charts/btcusd-5m-chart.png` (34 KB, 850×600)

---

## Phase 1: Core Adapter Implementation

### 1.1 Buat `src/adapters/chart.js`
**Agent:** Main Agent
**File:** `src/adapters/chart.js` (baru)

**Tanggung jawab:**
- Listen event `tv:chart:request` dari engine
- Fetch OHLCV + harga real dari Binance REST API
- Render chart via Playwright headless Chromium
- Simpan PNG ke `charts/` dengan timestamp
- Emit `discord:chart:image` dengan path file + metadata

**Spesifikasi teknis:**

```javascript
import http from 'node:http';
import { logger } from '../core/logger.js';
import { spawn } from 'node:child_process';

const log = logger.scope('chart');
const CHARTS_DIR = new URL('../charts/', import.meta.url);

export class ChartAdapter {
  name = 'chart';
  #engine;
  #rendererScript = new URL('../scripts/render-chart.mjs', import.meta.url);

  constructor(engine) {
    this.#engine = engine;
    engine.on('tv:chart:request', () => this.requestChart());
  }

  async start() {
    log.info('adapter chart aktif', {
      symbol: this.#engine.config.tvChartSymbol,
      interval: this.#engine.config.tvChartInterval,
    });
  }

  async stop() {
    log.info('adapter chart berhenti');
  }

  async requestChart() {
    const { tvChartSymbol, tvChartInterval } = this.#engine.config;
    log.info('permintaan render chart', { symbol: tvChartSymbol, interval: tvChartInterval });

    try {
      const result = await this.#renderChart(tvChartSymbol, tvChartInterval);
      this.#engine.emit('discord:chart:image', {
        symbol: tvChartSymbol,
        interval: tvChartInterval,
        filepath: result.filepath,
        size: result.size,
        at: new Date().toISOString(),
      });
    } catch (err) {
      log.error('render chart gagal', { error: err?.message, stack: err?.stack });
      this.#engine.emit('discord:reply', {
        channelId: this.#engine.config.discordAlertChannelId,
        content: `❌ Gagal generate chart ${tvChartSymbol}: ${err?.message ?? 'unknown error'}`,
      });
    }
  }

  async #renderChart(symbol, interval) {
    // Gunakan child process agar Playwright tidak mixed dengan bot process
    const result = await new Promise((resolve, reject) => {
      const proc = spawn('node', [this.#rendererScript.pathname, symbol, interval], {
        cwd: new URL('.', import.meta.url).pathname,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (chunk) => { stdout += chunk; });
      proc.stderr.on('data', (chunk) => { stderr += chunk; });

      proc.on('close', (code) => {
        if (code !== 0) {
          return reject(new Error(`renderer exited ${code}: ${stderr || stdout}`));
        }
        try {
          resolve(JSON.parse(stdout));
        } catch {
          reject(new Error(`invalid renderer output: ${stdout.slice(0, 200)}`));
        }
      });
    });

    return result;
  }
}
```

### 1.2 Buat `src/scripts/render-chart.mjs`
**Agent:** Sub-Agent A
**File:** `src/scripts/render-chart.mjs` (baru)

**Tanggung jawab:**
- Accept `symbol` dan `interval` via CLI args
- Fetch data dari Binance REST API
- Render HTML chart dengan lightweight-charts
- Screenshot via Playwright
- Output JSON ke stdout: `{ filepath, size, symbol, interval, lastPrice, timestamp }`

**Spesifikasi teknis:**

```javascript
#!/usr/bin/env node
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHARTS_DIR = join(__dirname, '..', 'charts');

const symbol = process.argv[2] || 'BTCUSDT';
const interval = process.argv[3] || '5m';

async function main() {
  mkdirSync(CHARTS_DIR, { recursive: true });
  
  const [klines, ticker] = await Promise.all([
    fetchBinanceKlines(symbol, interval),
    fetchBinanceTicker(symbol)
  ]);

  const html = buildChartHTML(symbol, interval, klines, ticker);
  const filepath = join(CHARTS_DIR, `${symbol.replace(/[^a-zA-Z0-9]/g, '_')}_${interval}_${Date.now()}.png`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 850, height: 600 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: filepath, type: 'png' });
  await browser.close();

  const stats = statSync(filepath);
  const result = {
    filepath,
    size: stats.size,
    symbol,
    interval,
    lastPrice: ticker.price,
    timestamp: new Date().toISOString(),
  };

  console.log(JSON.stringify(result));
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
```

### 1.3 Buat `src/scripts/build-chart-html.mjs`
**Agent:** Sub-Agent A
**File:** `src/scripts/build-chart-html.mjs` (baru)

**Tanggung jawab:**
- Terima data OHLCV + ticker + config
- Return HTML string siap pakai lightweight-charts
- Inject `window.__CHART_DATA__` untuk di-consume oleh Playwright

---

## Phase 2: Discord Integration

### 2.1 Update `src/adapters/discord.js`
**Agent:** Main Agent
**File:** `src/adapters/discord.js` (modifikasi)

**Tanggung jawab:**
- Add listener untuk event `discord:chart:image`
- Kirim image sebagai attachment ke Discord channel
- Support fallback: kirim file + caption jika upload gagal

**Spesifikasi teknis:**

```javascript
// Di constructor atau start():
this.#engine.on('discord:chart:image', (payload) => {
  this.sendChartImage(payload);
});

async sendChartImage({ filepath, symbol, interval, lastPrice, size, timestamp }) {
  const channel = await this.#getAlertChannel();
  if (!channel) return;

  const file = new AttachmentBuilder(filepath, { name: `chart-${symbol}-${interval}.png` });
  const embed = new EmbedBuilder()
    .setTitle(`📊 ${symbol} — ${interval}`)
    .setDescription(`Price: ${lastPrice}\nUpdated: <t:${Math.floor(Date.now() / 1000)}:R>`)
    .setImage(`attachment://chart-${symbol}-${interval}.png`)
    .setColor(0x26a69a)
    .setTimestamp();

  await channel.send({ embeds: [embed], files: [file] });
}
```

### 2.2 Update `src/commands/index.js`
**Agent:** Main Agent
**File:** `src/commands/index.js` (modifikasi)

**Tanggung jawab:**
- Command `!chart` sudah ada, tinggal pastikan emit `tv:chart:request` dengan argumen symbol/interval opsional

```javascript
chart: async (engine, args = []) => {
  const symbol = args[0] || engine.config.tvChartSymbol;
  const interval = args[1] || engine.config.tvChartInterval;
  
  // Override config temporarily for this request
  engine.config.tvChartSymbol = symbol;
  engine.config.tvChartInterval = interval;
  
  engine.emit('tv:chart:request');
  return `📊 Chart request untuk ${symbol} (${interval}) dikirim.`;
},
```

---

## Phase 3: Event Bus Contracts

### 3.1 Update event schema
**Agent:** Main Agent
**File:** `docs/PRD.md` (modifikasi)

**Event baru:**
- `discord:chart:image` — emitted oleh ChartAdapter setelah render sukses
  - Payload: `{ symbol, interval, filepath, size, lastPrice, at }`

**Event yang diubah:**
- `tv:chart:update` — tetap ada untuk compatibility, tapi sekarang di-handle oleh ChartAdapter
  - Payload: `{ symbol, interval, at }` (tetap sama)

### 3.2 Update adapter isolation test
**File:** `test/discord.test.js` (modifikasi)
- Tambah test: `discord:chart:image` dikirim sebagai attachment

---

## Phase 4: Testing Strategy

### 4.1 Unit Tests
**Agent:** Sub-Agent B
**File:** `test/chart-adapter.test.js` (baru)

**Test cases:**
1. `ChartAdapter` terinstan tanpa error
2. `requestChart()` emit `discord:chart:image` dengan filepath valid
3. `requestChart()` fallback ke `discord:reply` jika render gagal
4. `render-chart.mjs` menghasilkan PNG valid via child process
5. Binance API fetch sukses dan data valid
6. Handle Binance API error gracefully (fallback data)

### 4.2 Integration Tests
**File:** `test/integration.test.js` (modifikasi)
- Tambah UC-5: `!chart` menghasilkan `discord:chart:image` dengan attachment
- Tambah UC-6: `!chart BTCUSDT 1h` override default interval

### 4.3 E2E Tests
**Agent:** Sub-Agent B
**File:** `test/chart-e2e.test.js` (baru)

**Test cases:**
1. Playwright render chart dengan real Binance data → PNG valid
2. Multiple symbols: BTCUSDT, ETHUSDT
3. Multiple intervals: 5m, 15m, 1h
4. Verify chart metadata: price, timestamp, data source

---

## Phase 5: Documentation & Skill

### 5.1 Update `.kilo/agent/testing/SKILL.md`
**Agent:** Main Agent

Tambahkan section:
```markdown
## Chart Integration

Command untuk test chart:
- `node src/scripts/render-chart.mjs BTCUSDT 5m` — render chart manual
- `npm test -- test/chart-adapter.test.js` — test chart adapter
- `npm test -- test/chart-e2e.test.js` — test E2E Playwright
```

### 5.2 Update `docs/LIGHTWEIGHT_CHARTS_EVALUATION.md`
**Agent:** Main Agent

Tambah section "Implementation Plan" yang merujuk ke Phase 1-5 ini.

---

## Agent Manager Setup

### Main Agent
**Name:** `muna-chart-implementation`
**Prompt:** 
```
Implement Phase 1-5 of the chart integration plan.
Start with Phase 1.1 (src/adapters/chart.js), then 1.2 (render-chart.mjs), 
then 1.3 (build-chart-html.mjs), then Phase 2, 3, 4, 5.
Follow existing code style in src/.
Do not run npm install; dependencies already installed.
After each phase, run npm test to verify no regressions.
```

### Sub-Agent A
**Name:** `chart-renderer-scripts`
**Prompt:**
```
Create the chart rendering pipeline:
1. src/scripts/render-chart.mjs — CLI script that renders chart to PNG
2. src/scripts/build-chart-html.mjs — HTML generator for lightweight-charts

Use the existing charts/test-chart.html as reference for the HTML structure.
Ensure the script outputs JSON to stdout with filepath, size, symbol, interval, lastPrice.
Handle Binance API errors gracefully with fallback data.
Test with: node src/scripts/render-chart.mjs BTCUSDT 5m
```

### Sub-Agent B
**Name:** `chart-testing`
**Prompt:**
```
Create comprehensive tests for the chart integration:
1. test/chart-adapter.test.js — unit tests for ChartAdapter
2. Update test/integration.test.js — add UC-5 and UC-6 for chart command
3. test/chart-e2e.test.js — Playwright E2E tests

Ensure all tests pass with npm test.
Follow existing test patterns in the project.
```

---

## Execution Order

```
Week 1:
├── Day 1-2: Phase 1.1 — ChartAdapter (Main Agent)
├── Day 3: Phase 1.2 — render-chart.mjs (Sub-Agent A)
└── Day 4: Phase 1.3 — build-chart-html.mjs (Sub-Agent A)

Week 2:
├── Day 1-2: Phase 2 — Discord Integration (Main Agent)
├── Day 3: Phase 3 — Event Bus Contracts (Main Agent)
└── Day 4: Phase 4 — Testing (Sub-Agent B)

Week 3:
├── Day 1: Phase 5 — Documentation (Main Agent)
└── Day 2: Final integration test + bug fixes
```

---

## Success Criteria

- [ ] `npm test` passes semua 33 test existing + 10 test baru = 43/43 passing
- [ ] Command `!chart` di Discord menghasilkan chart PNG dengan harga real dari Binance
- [ ] Chart ditampilkan sebagai embed Discord dengan attachment
- [ ] Harga di chart sinkron dengan TradingView/Binance (±1% tolerance)
- [ ] Fallback ke data simulasi jika Binance API gagal
- [ ] Zero regression pada fitur existing (ping, tv:alert, webhook)

---

## Risk & Mitigation

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Playwright crash di production | High | Gunakan child process isolation, restart policy |
| Binance API rate limit | Medium | Cache 1 menit, fallback ke data simulasi |
| Chromium memory leak | Medium | Set `--no-sandbox`, limit concurrent renders |
| Discord attachment size limit (25MB) | Low | PNG kita cuma ~35KB, aman |
| Event bus blocking | Medium | Chart render async, jangan block engine |

---

## Files Changed Summary

| File | Action | Phase |
|------|--------|-------|
| `src/adapters/chart.js` | **BARU** | 1.1 |
| `src/scripts/render-chart.mjs` | **BARU** | 1.2 |
| `src/scripts/build-chart-html.mjs` | **BARU** | 1.3 |
| `src/adapters/discord.js` | MODIFY | 2.1 |
| `src/commands/index.js` | MODIFY | 2.2 |
| `docs/PRD.md` | MODIFY | 3.1 |
| `test/discord.test.js` | MODIFY | 3.2 |
| `test/chart-adapter.test.js` | **BARU** | 4.1 |
| `test/integration.test.js` | MODIFY | 4.2 |
| `test/chart-e2e.test.js` | **BARU** | 4.3 |
| `.kilo/agent/testing/SKILL.md` | MODIFY | 5.1 |
| `docs/LIGHTWEIGHT_CHARTS_EVALUATION.md` | MODIFY | 5.2 |
