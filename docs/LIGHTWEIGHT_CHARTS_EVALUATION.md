# Lightweight-Charts Data Flow — Research & Evaluation

## Ringkasan Singkat

**lightweight-charts** adalah library *rendering* chart TradingView yang berjalan di browser. Ia **TIDAK** memiliki datafeed bawaan. Data harus disuplai dari luar lewat:
- `series.setData([...])` untuk data historis
- `series.update(...)` untuk update real-time

Karena Muna adalah **Node.js Discord bot** (tanpa DOM browser), ada 3 jalur integrasi yang mungkin:

| Opsi | Deskripsi | Cocok untuk |
|------|-----------|-------------|
| **A. Web Dashboard** | Bot menyajikan halaman web dengan lightweight-charts; Discord hanya mengirim link | User yang mau chart interaktif |
| **B. Headless Render** | Gunakan Puppeteer/Playwright untuk render HTML + lightweight-charts, ambil screenshot, kirim ke Discord | Bot yang butuh gambar chart statis |
| **C. Data Provider API** | Bot menyediakan REST/WS API yang dilanjutkan ke frontend lightweight-charts | Arsitektur terpisah backend-frontend |

---

## Hasil Testing

### Test 1: Import Module (ESM)
```bash
npm install lightweight-charts
```
- **Result:** Berhasil di-import sebagai ESM (`5.2.1`)
- **Catatan:** Tidak bisa di-require via CJS, harus gunakan `import`

### Test 2: Data API
```javascript
import { createChart, CandlestickSeries } from 'lightweight-charts';
series.setData([...]);    // OK - set historis
series.update({...});     // OK - update real-time
chart.timeScale().scrollToRealtime(); // OK
```
- **Result:** API data berfungsi sesuai dokumentasi
- **Format data:** `{ time: UnixTimestampSec, open, high, low, close, volume? }`

### Test 3: Node.js Rendering (tanpa DOM)
```javascript
import { createChart } from 'lightweight-charts';
createChart(container); // container perlu DOM element + canvas
```
- **Result:** GAGAL — membutuhkan `document`, `window.requestAnimationFrame`, dan Canvas 2D context
- **Kesimpulan:** Tidak bisa langsung jalan di Node.js tanpa emulasi browser

### Test 4: jsdom + skia-canvas
```javascript
import { JSDOM } from 'jsdom';
global.document = new JSDOM().window.document;
```
- **Result:** GAGAL — `requestAnimationFrame` tidak tersedia di jsdom by default
- **Catatan:** lightweight-charts menggunakan RAF secara intensif untuk rendering

### Test 5: Puppeteer (Headless Chrome)
- **Result:** GAGAL di environment Codespaces — Chrome tidak bisa di-launch karena missing shared libraries (`libatk-1.0.so.0`)
- **Catatan:** Di lingkungan dengan Chrome terinstall, ini adalah jalur yang valid

---

## Data Flow Diagram

```mermaid
flowchart TB
    subgraph "Data Sources"
        REST[REST API<br/>Binance/Coinbase/etc]
        WS[WebSocket Feed<br/>Real-time ticks]
    end

    subgraph "Backend (Muna Bot)"
        Engine[Event Bus Engine]
        DataFeed[Data Feed Adapter<br/>REST + WS hybrid]
        CandleBuilder[Candle Builder<br/>Aggregate ticks → OHLCV]
        Cache[Cache/State<br/>Last bar, subscribers]
    end

    subgraph "Rendering Layer"
        direction TB
        HtmlPage[HTML Page<br/>lightweight-charts]
        ChartJS[Chart Instance<br/>createChart]
        Series[CandlestickSeries<br/>setData + update]
    end

    subgraph "Delivery"
        direction TB
        Screenshot[Screenshot<br/>Puppeteer/Playwright]
        Discord[Discord Channel<br/>Image attachment]
        WebDash[Web Dashboard<br/>Interactive chart]
    end

    REST -->|poll interval| DataFeed
    WS -->|stream ticks| DataFeed
    DataFeed --> Engine
    Engine --> CandleBuilder
    CandleBuilder --> Cache
    Cache -->|historikal bars| HtmlPage
    Cache -->|realtime updates| HtmlPage
    HtmlPage --> ChartJS
    ChartJS --> Series
    Series -->|render| Screenshot
    Screenshot --> Discord
    Series -->|interactive| WebDash

    style Engine fill:#4A90D9
    style DataFeed fill:#50C878
    style CandleBuilder fill:#FFA500
    style ChartJS fill:#9B59B6
    style Series fill:#9B59B6
```

---

## Event Flow Sequence

```mermaid
sequenceDiagram
    participant TV as TradingView Alert
    participant Engine as Muna Engine
    participant DataFeed as Data Feed Adapter
    participant REST as REST API
    participant WS as WebSocket
    participant Builder as Candle Builder
    participant Chart as lightweight-charts
    participant Discord as Discord Channel

    TV->>Engine: tv:alert (symbol, interval, message)
    Engine->>DataFeed: tv:chart:request
    DataFeed->>REST: GET /api/klines?symbol=BTCUSDT&interval=15m&limit=200
    REST-->>DataFeed: OHLCV historis
    DataFeed->>WS: subscribe(symbol, interval)
    WS-->>DataFeed: tick stream (real-time)
    DataFeed->>Builder: onTick(price, volume)
    Builder->>Builder: aggregate → candle
    Builder->>Chart: setData(historical)
    Builder->>Chart: update(newCandle)
    Chart->>Chart: render to canvas
    Note over Chart: Screenshot via Puppeteer
    Chart->>Discord: chart.png (attachment)
    Engine->>Discord: discord:notify (alert message)
```

---

## Review & Evaluation vs Current Architecture

### Current Architecture (chart-img)

```
Discord User → !chart → Engine → tv:chart:request → [placeholder] → (no image)
                                                            ↓
                                                    chart-img API (external)
                                                            ↓
                                                    PNG image → Discord
```

**Masalah:**
- Ketergantungan pada layanan eksternal (chart-img.com)
- API key disimpan di `.env`
- Watermark BASIC plan
- Rate limit 1 req/detik, 50 req/hari
- Tidak ada data historis atau real-time

### Proposed Architecture (lightweight-charts)

```
Discord User → !chart → Engine → tv:chart:request → DataFeed Adapter
                                                            ↓
                                                ┌───────────────┐
                                                │ REST API      │ (Binance/Coinbase)
                                                │ WebSocket     │ (real-time ticks)
                                                └───────┬───────┘
                                                        ↓
                                                Candle Builder
                                                (aggregate ticks → OHLCV)
                                                        ↓
                                                lightweight-charts
                                                (setData + update)
                                                        ↓
                                                Puppeteer Screenshot
                                                (headless Chrome)
                                                        ↓
                                                PNG → Discord
```

**Keunggulan:**
- Self-hosted, tidak tergantung chart-img.com
- Data live dari exchange (Binance, Coinbase, dll.)
- Bisa menampilkan historical + real-time
- Bisa mengirim chart interaktif via web dashboard
- Tanpa watermark

**Tantangan:**
- Membutuhkan Chrome/Chromium untuk rendering (Puppeteer)
- Lebih kompleks: perlu REST + WebSocket client
- Perlu Candle Builder untuk agregasi tick → candle
- Memory usage lebih tinggi dari chart-img

---

## Rekomendasi

### Untuk Muna Bot Saat Ini:

**Jalur A — Minimal Change (Chart Image via Puppeteer):**
1. Buat `ChartImageAdapter` yang menggunakan Puppeteer
2. Render HTML sederhana dengan lightweight-charts via CDN
3. Feed data dari Binance REST API (public, tanpa auth)
4. Ambil screenshot dan kirim sebagai attachment Discord
5. Tetap gunakan event bus: `tv:chart:request` → `discord:chart:image`

**Jalur B — Web Dashboard (OpenCharts-inspired):**
1. Tambahkan web server ke Muna (Express + WebSocket)
2. Frontend: React + lightweight-charts
3. Backend: Muna engine emit data melalui WebSocket
4. Discord command `!chart` mengirim link ke dashboard
5. Connection indicator seperti OpenCharts untuk status feed

---

## Data Format Reference

### lightweight-charts Bar Format
```javascript
{
  time: 1700000000,    // Unix timestamp in SECONDS
  open: 150.00,
  high: 152.50,
  low: 149.00,
  close: 151.75,
  volume: 1000000      // optional
}
```

### Binance REST Response (klines)
```json
[
  [
    1499640000000,      // Open time
    "0.01634000",       // Open
    "0.01650000",       // High
    "0.01626000",       // Low
    "0.01646000",       // Close
    "1487.68000000",    // Volume
    ...
  ]
]
```

### Binance WebSocket (kline stream)
```json
{
  "e": "kline",
  "s": "BTCUSDT",
  "k": {
    "t": 1499640000000,   // Start time
    "T": 1499643999999,   // End time
    "i": "15m",           // Interval
    "o": "0.01634000",    // Open
    "h": "0.01650000",    // High
    "l": "0.01626000",    // Low
    "c": "0.01646000",    // Close
    "v": "1487.68000000", // Volume
    "x": false            // Is closed?
  }
}
```

---

## Files Created/Modified

| File | Action | Description |
|------|--------|-------------|
| `scripts/fetch-chart.mjs` | **DELETED** | chart-img integration removed |
| `.kilo/agent/chart-img/SKILL.md` | **DELETED** | chart-img skill removed |
| `charts/` | **DELETED** | chart-img output directory removed |
| `.env` | Modified | Removed `CHART_IMG_API_KEY` |
| `.env.example` | Modified | Removed `CHART_IMG_API_KEY` |
| `package.json` | Modified | Removed `chart:test` and `chart:fetch` scripts |

---

## Next Steps (if proceeding)

1. Choose Jalur A or Jalur B
2. Implement DataFeed adapter untuk Binance/Coinbase
3. Create CandleBuilder untuk agregasi tick
4. Setup Puppeteer atau web server
5. Add tests untuk data feed
6. Update `!chart` command untuk emit event baru
