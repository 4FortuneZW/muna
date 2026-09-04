---
version: v3-20260904
title: TradingView → Discord Alert Automation - Project Plan
created: 2026-08-30
updated: 2026-09-04
---

# Project Plan: TradingView → Discord Alert Automation

## MVP Definition

**Goal**: Build a minimal viable product that receives TradingView webhook alerts, generates chart images with Fibo/S/R overlays, and sends formatted Discord alerts with long/short signals including daily levels (TDO, PDL, PDH, PWL, PWH, Monday levels). Primary focus: BTC & Gold.

**In Scope (MVP)**:
- TradingView webhook ingestion with validation
- Discord bot with embed alerts + chart images
- Chart generation with TradingView-style dark theme
- Basic Fibonacci retracement (23.6%-78.6%)
- Daily levels calculation (TDO, PDL, PDH, PWL, PWH, Monday)
- Long/Short signal generation with RR ratio
- Basic alert automation with cooldown
- Persistent storage (SQLite) for alerts and daily levels
- Error handling with retries and circuit breaker

**Out of Scope (Post-MVP)**:
- `/pricelevel` command (Fibo/SR/volume profile like POC/LVN/HVN)
- `/history` command (historical chart/plan lookup with date/price)
- `/sr <ticker>` command (standalone S/R query)
- Portfolio risk analysis with position sizing
- Advanced volume profile analysis
- Liquidation cluster detection
- Multi-timeframe analysis
- Backtesting engine

**MVP Success Criteria**:
- Webhook receives and validates TradingView alerts
- Discord alerts send within 5 seconds
- Chart images generated and attached
- Daily levels accurate within 0.01%
- Signal report includes all required fields
- 80%+ test coverage on core utilities

---

## Critical MVP Flow

```mermaid
flowchart TD
    START[TradingView Alert] --> WEBHOOK[Webhook Handler]
    WEBHOOK -->|Validate| AUTH{Valid Secret?}
    AUTH -->|No| REJECT_401[Return 401]
    AUTH -->|Yes| PARSE[Parse Payload]
    PARSE -->|Invalid| REJECT_400[Return 400]
    PARSE -->|Valid| STORE[Store in DB + Buffer]
    
    STORE --> CHART[Generate Chart]
    CHART --> FIBO[Calculate Fibo Levels]
    FIBO --> SR[Detect S/R Zones]
    SR --> ALERT{Price at Level?}
    
    ALERT -->|No| WAIT[Wait for Next Alert]
    ALERT -->|Yes| COOLDOWN{Cooldown OK?}
    COOLDOWN -->|No| WAIT
    COOLDOWN -->|Yes| SIGNAL{Confluence?}
    
    SIGNAL -->|No| INFO[Send Info Alert]
    SIGNAL -->|Yes| GENERATE[Generate Signal]
    
    GENERATE --> RR[Calculate RR Ratio]
    RR --> REPORT[Format Report with Daily Levels]
    REPORT --> IMAGE[Generate Chart Image]
    IMAGE --> DISCORD[Send to Discord]
    
    INFO --> DISCORD
    DISCORD --> END[Complete]
    
    DAILY[Daily Cron] --> FETCH[Fetch OHLC]
    FETCH --> CALC[Calculate TDO/PDL/PDH/PWL/PWH/Monday]
    CALC --> UPDATE[Update Fibo Base]
    UPDATE --> STORE
```

### MVP Critical Path (Ordered)

| Priority | Task | Dependencies | Risk |
|----------|------|--------------|------|
| P0 | Webhook endpoint + validation | None | HIGH |
| P0 | Discord adapter + embed formatting | None | HIGH |
| P0 | SQLite database setup | None | HIGH |
| P1 | Data buffer + persistence | P0 | MEDIUM |
| P1 | Daily levels calculation | P0 | MEDIUM |
| P1 | Chart generation (basic) | P0 | MEDIUM |
| P2 | Fibonacci calculation | P1 | MEDIUM |
| P2 | S/R zone detection (basic) | P1 | MEDIUM |
| P2 | Alert automation + cooldown | P1 | LOW |
| P3 | Signal generation + RR | P2 | LOW |
| P3 | Discord image chart | P2 | LOW |
| P3 | Multi-alert filtering | P2 | LOW |
| P4 | Testing + bug fixes | P3 | MEDIUM |
| P4 | Deployment + monitoring | P3 | MEDIUM |

**P0 = Blocker (must have first)**
**P1 = Critical (blocks core flow)**
**P2 = Important (blocks signal quality)**
**P3 = Enhancement (improves UX)**
**P4 = Polish (production readiness)**

---

## User Command Definitions

### MVP Commands (Implemented)

#### 1. `/sr <ticker>` - Support/Resistance Levels
**Description**: Show current support and resistance levels for a specific ticker
**Usage**: `/sr BTCUSDT` or `/sr XAUUSD`
**Response**:
```
**BTCUSDT Support/Resistance Levels**

**Resistance:**
- $52,400 (Pivot R1 - strong)
- $51,800 (Fibo 38.2% - medium)
- $50,500 (50 EMA - medium)

**Support:**
- $49,200 (Fibo 61.8% - strong)
- $48,100 (Pivot S1 - medium)
- $46,500 (200 EMA - strong)

**Current Price:** $50,100
**Nearest Resistance:** $50,500 (0.8% above)
**Nearest Support:** $49,200 (1.8% below)
```

**Logic**:
1. Fetch latest price data for ticker
2. Calculate pivot points (R1, R2, R3, S1, S2, S3)
3. Get Fibo levels from stored calculations
4. Get EMA levels (50, 200)
5. Cluster levels within 0.5% tolerance
6. Sort by strength (confluence count)
7. Format response with distance from current price

---

#### 2. `/pricelevel` - Detailed Level Analysis
**Description**: Show detailed analysis of current price level including Fibo, S/R, and volume profile (POC, LVN, HVN)
**Usage**: `/pricelevel` (uses current symbol from context)
**Response**:
```
**BTCUSDT Price Level Analysis**

**Current Price:** $50,100

**Fibonacci Levels:**
- 23.6%: $51,200 (resistance)
- 38.2%: $50,800 (resistance)
- 50%: $50,300 (near current)
- 61.8%: $49,800 (support)
- 78.6%: $48,900 (support)

**Support/Resistance:**
- Strong Resistance: $52,400 (pivot + Fibo confluence)
- Medium Resistance: $50,500 (50 EMA)
- Strong Support: $49,200 (Fibo 61.8% + volume)
- Medium Support: $48,100 (pivot S1)

**Volume Profile:**
- POC (Point of Control): $50,200
- LVN (Low Volume Node): $49,500
- HVN (High Volume Node): $50,100

**Analysis:** Price trading near POC, slight bullish bias. Next test: $50,500 resistance.
```

**Logic**:
1. Get current symbol from context or default to BTCUSDT
2. Fetch stored Fibo levels
3. Fetch S/R zones from detector
4. Calculate volume profile (POC, LVN, HVN) from recent volume data
5. Identify current price location relative to levels
6. Provide bias assessment (bullish/bearish/neutral)
7. **Note**: Volume profile is POST-MVP, will be added later

---

#### 3. `/history <timestamp>` - Historical Chart/Plan Lookup
**Description**: Retrieve historical chart or signal plan from a specific timestamp
**Usage**: `/history 2024-01-15 14:30` or `/history 1705312200000`
**Response**:
```
**Historical Plan - BTCUSDT 1H**
**Timestamp:** 2024-01-15 14:30 UTC

**Signal:** LONG
**Entry:** $48,500
**SL:** $47,800
**TP1:** $49,800 (RR 1:2.2)
**TP2:** $51,000 (RR 1:4.2)

**Daily Levels (at that time):**
- TDO: $48,200
- PDL: $47,500 | PDH: $49,100
- PWL: $46,800 | PWH: $49,500

**Chart:** [Chart image attached]

**Outcome:** TP1 hit at 18:45 UTC (+2.6%)
```

**Logic**:
1. Parse timestamp from user input (support multiple formats)
2. Query database for signal at or before that timestamp
3. If exact match: show that signal
4. If no exact match: find nearest signal within 1 hour
5. Retrieve chart image if cached, otherwise regenerate
6. Show outcome if trade was closed
7. **MVP Limitation**: Basic lookup only, advanced filtering post-MVP

---

#### 4. `/risk <ticker> <direction> <entry>` - Portfolio Risk Analysis
**Description**: Analyze risk for a potential trade based on current S/R and Fibo levels
**Usage**: `/risk BTCUSDT long 50100` or `/risk XAUUSD short 2050`
**Response**:
```
**Risk Analysis - BTCUSDT LONG @ $50,100**

**Entry:** $50,100
**Direction:** Long

**Key Levels:**
- Immediate Resistance: $50,500 (0.8% above)
- Strong Resistance: $52,400 (4.6% above)
- Immediate Support: $49,200 (1.8% below)
- Strong Support: $48,100 (4.0% below)

**Fibo Confluence:**
- Entry is above 61.8% Fibo ($49,800) ✓
- Below 50% Fibo ($50,300) - slight resistance
- In discount zone (bullish bias)

**Risk Assessment:**
- **Risk Level:** MEDIUM
- **Recommended SL:** $49,200 (at strong support)
- **Risk per unit:** $900 (1.8%)
- **TP1:** $52,400 (RR 1:2.6)
- **TP2:** $51,800 (RR 1:1.9)

**Portfolio Impact:**
- Position size for 1% risk: 0.55 BTC
- Position size for 2% risk: 1.11 BTC
- Max recommended: 1.5% of portfolio

**Warnings:**
- ⚠️ Price near 50 EMA - watch for rejection
- ⚠️ Volume declining - confirm breakout
```

**Logic**:
1. Parse ticker, direction, entry price from command
2. Validate entry price is numeric and positive
3. Fetch current S/R zones for ticker
4. Fetch current Fibo levels
5. Identify nearest levels above/below entry
6. Calculate risk distance to nearest support/resistance
7. Determine if entry is in premium/discount zone
8. Calculate RR ratio based on Fibo extensions
9. Provide position sizing recommendation based on portfolio risk %
10. Flag warnings (near EMA, volume declining, etc.)

**Post-MVP Enhancements**:
- Integration with actual portfolio balance
- Dynamic position sizing based on account size
- Correlation risk (if holding multiple positions)
- Margin requirements for leveraged trades

---

## Updated User Journey with Commands

### Trader Journey (BTC/Gold Focus)
```mermaid
flowchart LR
    A[Configure bot settings] --> B[Set watchlist: BTC, Gold]
    B --> C[Set risk parameters]
    C --> D[Bot monitors market 24/7]
    D --> E[Receive high-confidence signal]
    E --> F[Review chart with Fibo/S/R]
    F --> G[Check TDO, PDL, PDH levels]
    G --> H[Verify RR ratio 1:2+]
    H --> I{Decision}
    I -->|Approve| J[Execute trade]
    I -->|Reject| K[Ignore signal]
    J --> L[Set SL/TP]
    K --> D
    L --> M[Monitor position]
    
    M --> N{User queries}
    N -->|/SR| O[Check Support/Resistance]
    N -->|/PriceLevel| P[Check price levels]
    N -->|/History timestamp| Q[Check previous chart/plan]
    N -->|/Risk portfolio| R[Check portfolio risk]
    
    O --> S[View S/R zones]
    P --> S
    Q --> S
    R --> S
    
    S --> T[Analyze exposure]
    T --> U[Adjust position if needed]
    U --> D
```

### Command Interaction Flow
```mermaid
flowchart TD
    USER[User in Discord] -->|/sr BTCUSDT| SR_CMD[SR Command]
    USER -->|/pricelevel| PL_CMD[PriceLevel Command]
    USER -->|/history 2024-01-15| HIST_CMD[History Command]
    USER -->|/risk BTCUSDT long 50100| RISK_CMD[Risk Command]
    
    SR_CMD --> SR_LOGIC[Fetch S/R Zones]
    PL_CMD --> PL_LOGIC[Fetch Fibo + Volume Profile]
    HIST_CMD --> HIST_LOGIC[Query Historical Signal]
    RISK_CMD --> RISK_LOGIC[Calculate Risk Metrics]
    
    SR_LOGIC --> FORMAT[Format Response]
    PL_LOGIC --> FORMAT
    HIST_LOGIC --> FORMAT
    RISK_LOGIC --> FORMAT
    
    FORMAT --> EMBED[Create Discord Embed]
    EMBED --> SEND[Send to User]
```

---

## Updated User Touchpoints

```mermaid
flowchart TD
    subgraph "User Interaction Points"
        TV[TradingView Alert] -->|1. Trigger| WH[Webhook]
        WH -->|2. Process| BOT[Bot Engine]
        BOT -->|3. Analyze| ENGINE[Analysis Engine]
        ENGINE -->|4. Generate| CHART[Chart Image]
        ENGINE -->|5. Format| REPORT[Signal Report]
        CHART -->|6. Send| DISCORD[Discord]
        REPORT -->|7. Send| DISCORD
        DISCORD -->|8. Notify| USER[User]
        USER -->|9. Review| PHONE[Mobile/Desktop]
        USER -->|10. Decide| ACTION[Trade/Ignore]
        USER -->|11. /sr| SR_CMD[Support/Resistance]
        USER -->|12. /pricelevel| PL_CMD[Price Levels]
        USER -->|13. /history| HIST_CMD[Historical Data]
        USER -->|14. /risk| RISK_CMD[Risk Analysis]
    end
    
    subgraph "Backend Processing"
        BOT --> BUF[Data Buffer]
        BOT --> DB[(Database)]
        ENGINE --> FIBO[Fibo Calculator]
        ENGINE --> SR[S/R Detector]
        ENGINE --> SIGNAL[Signal Generator]
    end
    
    subgraph "User Feedback Loop"
        ACTION --> RESULT[Trade Outcome]
        RESULT --> REVIEW[Review performance]
        REVIEW --> ADJUST[Adjust settings]
        ADJUST --> BOT
        
        SR_CMD --> ANALYSIS[Market Analysis]
        PL_CMD --> ANALYSIS
        HIST_CMD --> ANALYSIS
        RISK_CMD --> ANALYSIS
        
        ANALYSIS --> USER
    end
```

---

## Post-MVP Command Roadmap

### Phase 2 Commands (After MVP)
```mermaid
flowchart LR
    MVP[MVP Complete] --> CMD1[/pricelevel with Volume Profile]
    CMD1 --> CMD2[/history with Advanced Filters]
    CMD2 --> CMD3[Portfolio Integration]
    CMD3 --> CMD4[Position Sizing Calculator]
    CMD4 --> CMD5[Correlation Risk Analysis]
    CMD5 --> CMD6[Backtesting Engine]
```

**Post-MVP Command Details**:

#### `/pricelevel` Enhanced (Post-MVP)
- Add Volume Profile: POC, VAH, VAL, LVN, HVN
- Add order book depth analysis
- Add liquidity map
- Show institutional levels

#### `/history` Enhanced (Post-MVP)
- Date range queries: `/history 2024-01-01 to 2024-01-31`
- Filter by signal type: `/history type:long`
- Filter by outcome: `/history outcome:win`
- Export to CSV/JSON

#### New Commands (Post-MVP)
- `/portfolio` - View current positions and P&L
- `/backtest` - Run strategy backtest
- `/optimize` - Optimize parameters
- `/alert` - Create custom alert
- `/export` - Export data

---

## MVP Task List (Ordered)

### Phase 1: Foundation (Week 1)
- [ ] 1.1 Project structure + TypeScript setup
- [ ] 1.2 SQLite database + repositories
- [ ] 1.3 Validation schemas (Zod)
- [ ] 1.4 Error handling (circuit breaker, retry)
- [ ] 1.5 Security (encryption, sanitization)

### Phase 2: Core Data (Week 2)
- [ ] 2.1 Webhook endpoint with Express
- [ ] 2.2 Discord adapter
- [ ] 2.3 Data buffer + persistence
- [ ] 2.4 Daily levels calculation
- [ ] 2.5 Health checks + metrics

### Phase 3: Analysis (Week 3)
- [ ] 3.1 Chart generation (lightweight-charts)
- [ ] 3.2 Fibonacci calculation
- [ ] 3.3 S/R detection (pivot + MA)
- [ ] 3.4 Alert automation + cooldown

### Phase 4: Signals (Week 4)
- [ ] 4.1 Signal generation + RR ratio
- [ ] 4.2 Discord image chart
- [ ] 4.3 Multi-alert filtering
- [ ] 4.4 Basic commands: `/sr`, `/risk`, `/pricelevel`, `/history`

### Phase 5: Testing (Week 5)
- [ ] 5.1 Unit tests (80% coverage)
- [ ] 5.2 Integration tests
- [ ] 5.3 E2E tests
- [ ] 5.4 Performance tests

### Phase 6: Deployment (Week 6)
- [ ] 6.1 PM2 setup
- [ ] 6.2 Environment configuration
- [ ] 6.3 Monitoring + logging
- [ ] 6.4 Backup scripts
- [ ] 6.5 Documentation

---

## MVP Command Specifications

### 1. `/sr <ticker>`
**Input**: Ticker symbol (e.g., BTCUSDT, XAUUSD)
**Output**: Support/Resistance levels with strength
**Data Source**: Pivot points, Fibo levels, EMA
**Response Time**: < 500ms
**Cache**: 5 minutes

### 2. `/pricelevel`
**Input**: None (uses context ticker)
**Output**: Detailed price level analysis
**Data Source**: Fibo, S/R, Volume Profile (MVP: basic only)
**Response Time**: < 1s
**Cache**: 1 minute
**Note**: Volume Profile (POC/LVN/HVN) is POST-MVP

### 3. `/history <timestamp>`
**Input**: Date/time string or timestamp
**Output**: Historical signal/plan at that time
**Data Source**: Database (signals + alerts)
**Response Time**: < 1s
**Cache**: N/A (direct DB query)
**Note**: Advanced filtering is POST-MVP

### 4. `/risk <ticker> <direction> <entry>`
**Input**: Ticker, direction (long/short), entry price
**Output**: Risk analysis with SL, TP, RR, position sizing
**Data Source**: Current S/R, Fibo, daily levels
**Response Time**: < 500ms
**Cache**: 30 seconds
**Note**: Portfolio integration is POST-MVP

---

## Non-Functional Requirements (MVP)

### Performance
- Webhook response time: < 100ms
- Chart generation: < 500ms
- Discord send: < 2s
- Command response: < 1s
- Memory usage: < 500MB
- Database queries: < 50ms

### Reliability
- Uptime: 99.5%
- Data persistence: 100% (no data loss)
- Alert delivery: 99% success rate
- Circuit breaker: opens after 5 failures
- Retry: 3 attempts with exponential backoff

### Security
- Webhook secret validation
- Input sanitization
- Rate limiting: 100 req/min per IP
- Audit logging
- No secrets in code

### Observability
- Structured logging (JSON)
- Metrics endpoint (/metrics)
- Health check endpoint (/health)
- Error tracking
- Performance monitoring

---

## Post-MVP Enhancements

### Phase 2: Advanced Features
1. **Volume Profile Analysis**
   - POC (Point of Control)
   - VAH/VAL (Value Area High/Low)
   - LVN (Low Volume Node)
   - HVN (High Volume Node)

2. **Advanced History**
   - Date range queries
   - Filter by signal type/outcome
   - Export capabilities
   - Performance analytics

3. **Portfolio Integration**
   - Connect to exchange API
   - Track open positions
   - Calculate unrealized P&L
   - Dynamic position sizing

4. **Risk Management**
   - Correlation risk
   - Margin calculations
   - Max drawdown limits
   - Daily loss limits

### Phase 3: Intelligence
1. **Machine Learning**
   - Signal quality prediction
   - Optimal parameter tuning
   - Market regime detection

2. **Advanced Analytics**
   - Backtesting engine
   - Strategy optimization
   - Performance attribution

3. **Multi-User Support**
   - Multiple Discord servers
   - Per-user watchlists
   - Custom risk parameters

### 1. Get Data TradingView to Chart
- [ ] Set up TradingView webhook endpoint to receive alert data
- [ ] Parse incoming TradingView webhook payload (symbol, price, time)
- [ ] Store received data in memory/database for chart generation
- [ ] Validate webhook signatures/security (x-tv-secret header)
- [ ] Handle webhook retries and error cases

### 2. Send Data to Discord
- [ ] Configure Discord bot token and channel IDs
- [ ] Set up Discord adapter in engine
- [ ] Create message formatting for alerts
- [ ] Implement error handling for Discord API failures
- [ ] Test message delivery with sample data

### 3. Chart with Line Trading View
- [ ] Integrate chart generation library (e.g., lightweight-charts, chart.js)
- [ ] Plot price line from TradingView data
- [ ] Add timeframe selector (1m, 5m, 15m, 1h, 4h, 1D)
- [ ] Style chart to match TradingView aesthetics
- [ ] Export chart as image for Discord

### 4. Refine Color
- [ ] Define color palette (bullish/bearish/grid/background)
- [ ] Apply TradingView-like dark theme
- [ ] Ensure color contrast for readability
- [ ] Create config file for color themes

### 5. Focus Implementation in BTC / Gold Price
- [ ] Add BTC/USDT and XAU/USD (Gold) as primary symbols
- [ ] Configure symbol-specific settings
- [ ] Test data feed for both assets
- [ ] Add symbol selector in alerts

### 6. Implementation Basic Fibo
- [ ] Calculate Fibonacci retracement levels (23.6%, 38.2%, 50%, 61.8%, 78.6%)
- [ ] Identify swing highs and swing lows for Fibo calculation
- [ ] Draw Fibo lines on chart
- [ ] Handle Fibo extension levels (1.618, 2.618, etc.)

### 7. Implementation Daily
- [ ] Fetch daily OHLC data from TradingView
- [ ] Calculate daily open, high, low, close
- [ ] Store daily levels for signal generation
- [ ] Implement daily session reset logic

### 8. Alert Automation
- [ ] Define alert conditions (price crossing Fibo level)
- [ ] Implement alert triggering logic
- [ ] Add alert cooldown/throttling
- [ ] Create alert priority levels (info, warning, signal)

### 9. Discord Image Chart
- [ ] Generate chart image from chart library
- [ ] Compress image for Discord (max 8MB)
- [ ] Upload image to Discord with alert message
- [ ] Add embed formatting for rich display

### 10. Multi-Alert & Filtering
- [ ] Define watchlist of altcoins
- [ ] Implement volume filter
- [ ] Add liquidity detection filter
- [ ] Set maximum concurrent alerts limit
- [ ] Create alert categorization (BTC/Gold vs Alts)

### 11. Long/Short Signal with RR Ratio
- [ ] Calculate Risk:Reward ratio for entries
- [ ] Define TP1, TP2, TP3 levels based on Fibo/liquidity
- [ ] Identify deviation zone phases (accumulation, markup, distribution, markdown)
- [ ] Generate Long/Short plan with entry, SL, TP levels
- [ ] Include TDO, PDL, PDH, PWL, PWH, Monday Open/High/Low in signal report

---

## Research Questions

### Q1: How to Get TradingView Data with Historical Data?
**Question:** What's the best method to fetch historical OHLC data from TradingView? Webhook vs API vs scraping?
**Solution Needed:** 
- Evaluate TradingView Webhook for real-time data
- Research TradingView REST API alternatives (if available)
- Consider third-party data providers (CoinGecko, Binance API) as backup
- Determine data granularity needed (1m to 1D)

### Q2: Fibo Story Based On Daily or Else? How to Define That?
**Question:** Should Fibonacci levels be calculated on daily timeframe, swing points, or auto-detected?
**Solution Needed:**
- Define Fibo calculation method (daily swing vs intraday swing)
- Implement swing point detection algorithm (ZigZag, fractals)
- Add configuration for Fibo timeframe selection
- Test accuracy on different market conditions

### Q3: How to Get the Correct Fibo with Precision if It Has Noise/Liquidation?
**Question:** How to filter out noise and liquidation wicks for accurate Fibo levels?
**Solution Needed:**
- Implement ATR-based filtering
- Add volume profile analysis to identify real swings
- Use Heiken-Ashi or smoothed data for swing detection
- Implement liquidation cluster detection from exchange data

### Q4: How Model Detect Support Resistance Zone?
**Question:** What algorithm to use for S/R zone detection?
**Solution Needed:**
- Implement pivot points (daily/weekly)
- Add volume profile analysis (POC, VAH, VAL)
- Use moving averages as dynamic S/R
- Implement fractal-based S/R detection
- Add clustering algorithm for price levels

### Q5: How to Get Alert Automation?
**Question:** How to trigger alerts automatically without manual intervention?
**Solution Needed:**
- Set up cron job/scheduler for daily checks
- Implement event-driven alerts from webhook data
- Add condition-based alert triggers
- Create alert queue system

### Q6: How to Send Alert to Discord?
**Question:** What's the best way to send formatted alerts to Discord?
**Solution Needed:**
- Use Discord.js library for bot
- Implement embeds for rich formatting
- Add buttons/interactions for quick actions
- Handle rate limits and retries

### Q7: How to Design Chart Signal?
**Question:** What elements should be included in the chart signal image?
**Solution Needed:**
- Include Fibo levels
- Mark entry, SL, TP levels
- Highlight S/R zones
- Add signal direction indicator (Long/Short)
- Include timestamp and symbol

### Q8: How to Send Images Chart to Discord?
**Question:** How to generate and send chart images to Discord?
**Solution Needed:**
- Use headless browser (Puppeteer) or chart library export
- Compress images before upload
- Implement image hosting if needed
- Handle Discord file size limits

### Q9: How Many Altcoin That Will To Be Entry?
**Question:** What's the scope of altcoins to monitor?
**Solution Needed:**
- Define watchlist size (10, 50, 100 coins)
- Implement priority ranking by volume/market cap
- Add filter for liquidity (min daily volume)
- Consider exchange availability

### Q10: Long/Short Plan with RR Ratio Based on Liquidity and TP1/TP2, Deviation Zone Phase?
**Question:** How to calculate RR ratio and identify deviation zones?
**Solution Needed:**
- Implement liquidity map detection (stop hunts, liquidity sweeps)
- Define deviation zone phases (Premium/Discount)
- Calculate RR based on SL distance and TP targets
- Add confidence score to signals

### Q11: Signal Must Have TDO - PDL - PDH - PWL - PWH - Monday Open - Monday High - Monday Low
**Question:** How to calculate and include these levels in signal report?
**Solution Needed:**
- TDO (True Daily Open): Previous day close → current day open
- PDL (Previous Day Low), PDH (Previous Day High)
- PWL (Previous Week Low), PWH (Previous Week High)
- Monday Open/High/Low for weekly context
- Add indicator-based bias (bullish/bearish indicators)
- Format as text report alongside chart

---

## Implementation Order

1. **Phase 1 - Data Foundation**: Tasks 1, 2, 7
2. **Phase 2 - Visualization**: Tasks 3, 4, 5, 6
3. **Phase 3 - Alert System**: Tasks 8, 9, 10
4. **Phase 4 - Signal Logic**: Task 11
5. **Phase 5 - Research & Refinement**: All research questions

## Dependencies

- Node.js runtime
- TradingView webhook endpoint
- Discord bot token
- Chart generation library
- MCP server for agent integration

## Notes

- All alerts must include TDO, PDL, PDH, PWL, PWH, Monday levels
- Primary focus: BTC and Gold
- Secondary: Top altcoins by volume
- Signal quality > Signal quantity

## Task & Method Diagrams

### Overall System Flow
```mermaid
flowchart TD
    TV[TradingView Alert] --> WH[Webhook Handler]
    WH --> DP[Data Parser]
    DP --> SB[In-Memory Buffer]
    SB --> CG[Chart Generator]
    CG --> FC[Fibo Calculator]
    FC --> SR[S/R Zone Detector]
    SR --> AC[Alert Checker]
    AC --> RR[RR Calculator]
    RR --> DR[Discord Reporter]
    DR --> DC[Discord Channel]
    DS[Daily Scheduler] --> DL[Daily Levels]
    DL --> FC
    DL --> DR
```

### Task 1: Webhook Endpoint
```mermaid
flowchart TD
    TV[TradingView] -->|POST /webhook/tv| WH[Webhook Handler]
    WH -->|Validate x-tv-secret| DP{Valid?}
    DP -->|No| ERR[Return 401]
    DP -->|Yes| PARSE[Parse JSON]
    PARSE -->|Invalid| ERR2[Return 400]
    PARSE -->|Valid| EMIT[Emit tv:alert]
    EMIT --> BUF[Store in Buffer]
    BUF --> OK[Return 200]
```

### Task 2: Discord Adapter
```mermaid
flowchart TD
    TV_ALERT[tv:alert event] --> FORMAT[Format Embed]
    FORMAT --> COLOR{Bullish/Bearish?}
    COLOR -->|Bullish| GREEN[Set Green Color]
    COLOR -->|Bearish| RED[Set Red Color]
    GREEN --> SEND[Send to Discord]
    RED --> SEND
    SEND -->|Success| LOG[Log Success]
    SEND -->|429| WAIT[Wait + Retry]
    WAIT --> SEND
    SEND -->|Fail| ERR[Log Error]
```

### Task 3: Daily Levels
```mermaid
flowchart TD
    CRON[Daily Cron 00:00 UTC] --> FETCH[Fetch OHLC]
    FETCH -->|Binance API| PARSE[Parse Data]
    FETCH -->|Fallback| ALT[Alternative Source]
    PARSE --> CALC[Calculate Levels]
    CALC --> TDO[TDO = Prev Close]
    CALC --> PDL[PDL = Prev Low]
    CALC --> PDH[PDH = Prev High]
    CALC --> PWL[PWL = Week Low]
    CALC --> PWH[PWH = Week High]
    CALC --> MON[Monday O/H/L]
    TDO --> STORE[Store Daily Levels]
    PDL --> STORE
    PDH --> STORE
    PWL --> STORE
    PWH --> STORE
    MON --> STORE
```

### Task 4: Chart Generation
```mermaid
flowchart TD
    DATA[Price Data] --> CREATE[Create Chart]
    CREATE --> STYLE[Apply Dark Theme]
    STYLE --> PLOT[Plot Candlesticks]
    PLOT --> OVERLAY[Add Overlays]
    OVERLAY --> FIBO[Fibo Lines]
    OVERLAY --> SR[S/R Zones]
    OVERLAY --> MARKERS[Signal Markers]
    MARKERS --> EXPORT[Export PNG]
    EXPORT --> COMPRESS[Compress <8MB]
    COMPRESS --> RETURN[Return Buffer]
```

### Task 5: Color Theme
```mermaid
flowchart TD
    CONFIG[Theme Config] --> BULLISH[Bullish: #26a69a]
    CONFIG --> BEARISH[Bearish: #ef5350]
    CONFIG --> GRID[Grid: #2a2e39]
    CONFIG --> BG[Background: #131722]
    BULLISH --> APPLY[Apply to Chart]
    BEARISH --> APPLY
    GRID --> APPLY
    BG --> APPLY
    APPLY --> EMBED[Apply to Embeds]
```

### Task 6: BTC/Gold Focus
```mermaid
flowchart TD
    WEBHOOK[Webhook Data] --> FILTER{Symbol in PRIMARY_SYMBOLS?}
    FILTER -->|No| IGNORE[Log & Ignore]
    FILTER -->|Yes| PRECISION[Apply Precision]
    PRECISION --> BTC[BTC: 2 decimals]
    PRECISION --> GOLD[Gold: 2 decimals]
    BTC --> PROCESS[Process Data]
    GOLD --> PROCESS
```

### Task 7: Fibonacci Calculation
```mermaid
flowchart TD
    DATA[Price Buffer] --> ZIGZAG[ZigZag Algorithm]
    ZIGZAG -->|Deviation 5%| SWING[Swing Highs/Lows]
    SWING --> ATR[ATR Filter]
    ATR -->|>1.5x ATR| VALID[Valid Swing]
    ATR -->|<1.5x ATR| NOISE[Filter as Noise]
    VALID --> CALC[Calculate Fibo Levels]
    CALC --> RETRACE[Retracement: 23.6-78.6%]
    CALC --> EXTEND[Extension: 1.618-3.618]
    RETRACE --> DRAW[Draw on Chart]
    EXTEND --> DRAW
```

### Task 8: Fibo Story Chart
```mermaid
flowchart TD
    MARKET[Market Data] --> PHASE[Detect Phase]
    PHASE -->|ADX>25| TRENDING[Trending: Markup/Distribution]
    PHASE -->|ADX<20| RANGING[Ranging: Accumulation/Markdown]
    TRENDING --> DEV{Price vs 61.8% Fibo}
    RANGING --> DEV
    DEV -->|Below| DISCOUNT[Discount Zone: Long Bias]
    DEV -->|Above| PREMIUM[Premium Zone: Short Bias]
    DISCOUNT --> COLOR1[Color Fibo Green]
    PREMIUM --> COLOR2[Color Fibo Red]
    COLOR1 --> LABEL[Add Phase Label]
    COLOR2 --> LABEL
```

### Task 9: Alert Trigger
```mermaid
flowchart TD
    PRICE[Current Price] --> CROSS{Crosses Fibo Level?}
    CROSS -->|No| WAIT[Wait]
    CROSS -->|Yes| CONFLUENCE{Confluence with S/R?}
    CONFLUENCE -->|No| INFO[Info Alert]
    CONFLUENCE -->|Yes| SIGNAL[Signal Alert]
    INFO --> COOLDOWN[Cooldown 15min]
    SIGNAL --> COOLDOWN
    COOLDOWN --> QUEUE[Add to Queue]
```

### Task 10: Discord Image Chart
```mermaid
flowchart TD
    SIGNAL[Signal Data] --> GENERATE[Generate Chart]
    GENERATE --> OVERLAYS[Add Overlays]
    OVERLAYS --> SCREENSHOT[Take Screenshot]
    SCREENSHOT --> SIZE{Size <8MB?}
    SIZE -->|Yes| ATTACH[Attach to Embed]
    SIZE -->|No| COMPRESS[Compress with Sharp]
    COMPRESS --> RESIZE[Resize to 1200px]
    RESIZE --> ATTACH
    ATTACH --> SEND[Send to Discord]
```

### Task 11: Multi-Alert Filtering
```mermaid
flowchart TD
    ALERT[Incoming Alert] --> WATCHLIST{In Watchlist?}
    WATCHLIST -->|No| REJECT[Reject]
    WATCHLIST -->|Yes| VOLUME{Volume >$50M?}
    VOLUME -->|No| REJECT
    VOLUME -->|Yes| LIQUIDITY{Liquidity >$100k?}
    LIQUIDITY -->|No| REJECT
    LIQUIDITY -->|Yes| PRIORITY[Assign Priority]
    PRIORITY --> BTC_GOLD[BTC/Gold: Priority 1]
    PRIORITY --> ALTS[Alts: Priority 2]
    BTC_GOLD --> QUEUE[Alert Queue]
    ALTS --> QUEUE
    QUEUE --> LIMIT{Under Limits?}
    LIMIT -->|Yes| PROCESS[Process Alert]
    LIMIT -->|No| DROP[Drop Alert]
```

### Task 12: Long/Short Signal
```mermaid
flowchart TD
    ENTRY[Entry Price] --> DIRECTION{Direction?}
    DIRECTION -->|Long| CALC_SL_LONG[SL = Entry - Risk]
    DIRECTION -->|Short| CALC_SL_SHORT[SL = Entry + Risk]
    CALC_SL_LONG --> TP1_LONG[TP1 = Entry + 1.618x Risk]
    CALC_SL_SHORT --> TP1_SHORT[TP1 = Entry - 1.618x Risk]
    TP1_LONG --> TP2[TP2 = 2.618x Risk]
    TP1_SHORT --> TP2
    TP2 --> TP3[TP3 = 3.618x Risk]
    TP3 --> RR[Calculate RR Ratio]
    RR --> DEV[Deviation Zone]
    DEV --> CONF[Confidence Score]
    CONF --> REPORT[Generate Report]
```

### Task 13: Signal Report
```mermaid
flowchart TD
    SIGNAL[Signal Data] --> DAILY[Add Daily Levels]
    DAILY --> TDO[TDO]
    DAILY --> PDL[PDL/PDH]
    DAILY --> PWL[PWL/PWH]
    DAILY --> MON[Monday O/H/L]
    SIGNAL --> INDICATORS[Add Indicators]
    INDICATORS --> RSI[RSI]
    INDICATORS --> MACD[MACD]
    INDICATORS --> EMA[EMA Cross]
    TDO --> FORMAT[Format Text Report]
    PDL --> FORMAT
    PWL --> FORMAT
    MON --> FORMAT
    RSI --> FORMAT
    MACD --> FORMAT
    EMA --> FORMAT
    FORMAT --> EMBED[Create Discord Embed]
    EMBED --> SEND[Send with Chart Image]
```

### Testing Flow
```mermaid
flowchart TD
    UNIT[Unit Tests] -->|Pass| IT[Integration Tests]
    IT -->|Pass| E2E[E2E Tests]
    E2E -->|Pass| MANUAL[Manual Validation]
    MANUAL -->|Pass| DEPLOY[Deploy]
    UNIT -->|Fail| FIX[Fix Code]
    IT -->|Fail| FIX
    E2E -->|Fail| FIX
    FIX --> UNIT
```

### Data Flow Diagram
```mermaid
flowchart LR
    subgraph Input
        TV[TradingView Webhook]
        API[Exchange APIs]
    end
    subgraph Processing
        BUFFER[Data Buffer]
        CHART[Chart Generator]
        FIBO[Fibo Calculator]
        SR[S/R Detector]
        ALERT[Alert Checker]
        SIGNAL[Signal Generator]
    end
    subgraph Output
        DC[Discord Channel]
        IMG[Chart Images]
        REPORT[Text Reports]
    end
    TV --> BUFFER
    API --> BUFFER
    BUFFER --> CHART
    CHART --> FIBO
    FIBO --> SR
    SR --> ALERT
    ALERT --> SIGNAL
    SIGNAL --> DC
    CHART --> IMG
    SIGNAL --> REPORT
```

### Sequence Diagrams

#### Webhook to Discord Sequence
```mermaid
sequenceDiagram
    actor TV as TradingView
    participant WH as Webhook Handler
    participant DP as Data Parser
    participant BUF as Data Buffer
    participant CH as Chart Generator
    participant FB as Fibo Calculator
    participant SR as S/R Detector
    participant AC as Alert Checker
    participant DC as Discord Client
    actor User as Discord User

    TV->>WH: POST /webhook/tv (symbol, price)
    WH->>WH: Validate x-tv-secret
    WH->>DP: Parse JSON payload
    DP->>BUF: Store price data
    DP->>CH: Request chart generation
    CH->>FB: Request Fibo levels
    FB->>CH: Return Fibo levels
    CH->>SR: Request S/R zones
    SR->>CH: Return S/R zones
    CH->>CH: Generate chart image
    CH->>AC: Check alert conditions
    AC->>AC: Evaluate confluence
    alt Signal triggered
        AC->>DC: Send alert with chart
        DC->>User: Display embed + image
    else No signal
        AC->>BUF: Wait for next alert
    end
```

#### Daily Levels Update Sequence
```mermaid
sequenceDiagram
    actor CRON as Cron Scheduler
    participant API as Exchange API
    participant DL as Daily Levels
    participant FB as Fibo Calculator
    participant DB as Data Buffer

    CRON->>API: Fetch daily OHLC
    API->>DL: Return OHLC data
    DL->>DL: Calculate TDO, PDL, PDH
    DL->>DL: Calculate PWL, PWH
    DL->>DL: Calculate Monday O/H/L
    DL->>FB: Update Fibo base points
    DL->>DB: Store daily levels
    DB->>DB: Update ring buffer
```

#### Signal Generation Sequence
```mermaid
sequenceDiagram
    participant AC as Alert Checker
    participant SG as Signal Generator
    participant RR as RR Calculator
    participant DZ as Deviation Zone
    participant CF as Confidence
    participant DR as Discord Reporter

    AC->>SG: Trigger signal (symbol, price)
    SG->>SG: Calculate Entry, SL
    SG->>RR: Calculate RR ratio
    RR->>SG: Return RR1, RR2, RR3
    SG->>DZ: Calculate deviation zone
    DZ->>SG: Return zone type
    SG->>CF: Calculate confidence
    CF->>SG: Return confidence level
    SG->>DR: Generate signal report
    DR->>DR: Format daily levels
    DR->>DR: Add indicator bias
    DR->>DR: Create Discord embed
    DR->>DR: Generate chart image
    DR->>DR: Send to Discord
```

#### Chart Generation Sequence
```mermaid
sequenceDiagram
    participant CG as Chart Generator
    participant LC as Lightweight Charts
    participant SH as Sharp
    participant DC as Discord Client

    CG->>LC: Create chart instance
    CG->>LC: Set dark theme
    CG->>LC: Plot candlesticks
    CG->>LC: Add Fibo overlays
    CG->>LC: Add S/R zones
    CG->>LC: Add signal markers
    CG->>LC: Take screenshot
    LC->>CG: Return base64 PNG
    CG->>SH: Compress image
    SH->>CG: Return compressed buffer
    CG->>DC: Return chart image
    DC->>DC: Attach to embed
```

### Class Diagrams

#### Core Classes
```mermaid
classDiagram
    class Engine {
        -config: Config
        -adapters: Map
        -commands: Map
        +registerAdapter(adapter)
        +registerCommand(name, handler)
        +on(event, callback)
        +emit(event, data)
        +boot()
        +shutdown()
    }

    class WebhookAdapter {
        -engine: Engine
        -server: http.Server
        +start(port)
        +stop()
        -handleRequest(req, res)
        -validateSecret(secret)
        -parsePayload(body)
    }

    class DiscordAdapter {
        -engine: Engine
        -client: Client
        -channelId: string
        +start()
        +stop()
        -sendAlert(alert)
        -formatEmbed(alert)
        -retryWithBackoff(fn)
    }

    class DataBuffer {
        -buffers: Map~string, CircularBuffer~
        -maxSize: number
        -ttl: number
        +add(symbol, data)
        +get(symbol, count)
        -cleanup(symbol)
    }

    class ChartGenerator {
        -chart: IChart
        +generate(symbol, data, overlays)
        -addOverlays(chart, overlays)
        -exportPNG()
    }

    class FiboCalculator {
        -atrPeriod: number
        -atrMultiplier: number
        +calculateSwingPoints(data)
        +calculateRetracement(high, low)
        +calculateExtension(high, low)
        -calculateATR(data, index, period)
    }

    class SRDetector {
        +detect(data, volumeProfile)
        -calculatePivotPoints(data)
        -calculateVolumeProfile(data)
        -calculateMALevels(data)
        -detectFractals(data)
        -clusterLevels(levels, tolerance)
    }

    class AlertChecker {
        -cooldowns: Map~string, number~
        -cooldownPeriod: number
        +check(symbol, price, fibo, sr, daily)
        -priceCrossedLevel(price, level)
        -checkConfluence(level, zones)
    }

    class SignalGenerator {
        +generate(symbol, entry, direction, fibo, sr, daily)
        -calculateSL(direction, entry, fibo, sr)
        -calculateTP(direction, entry, sl, extension)
        -calculateDeviationZone(price, fibo)
        -calculateConfidence(fibo, sr, daily)
    }

    class DailyLevelsCalculator {
        -dailyOHLC: Array
        -weeklyOHLC: Array
        +fetchDailyOHLC(symbol)
        -calculateLevels()
        -getThisWeekData()
    }

    class AlertFilter {
        -watchlist: Set~string~
        -minVolume: number
        +loadWatchlist()
        +checkVolume(symbol)
        +getPriority(symbol)
    }

    Engine --> WebhookAdapter
    Engine --> DiscordAdapter
    Engine --> DataBuffer
    Engine --> ChartGenerator
    Engine --> FiboCalculator
    Engine --> SRDetector
    Engine --> AlertChecker
    Engine --> SignalGenerator
    Engine --> DailyLevelsCalculator
    Engine --> AlertFilter
```

#### Utility Classes
```mermaid
classDiagram
    class CircularBuffer {
        -buffer: Array
        -maxSize: number
        +add(item)
        +getLast(count)
        +cleanup(cutoff)
    }

    class DiscordReporter {
        -channel: TextChannel
        +formatSignalReport(signal)
        +sendSignal(signal, chartImage)
        -createEmbed(signal)
        -attachImage(image)
    }

    class ThemeConfig {
        -bullish: string
        -bearish: string
        -grid: string
        -background: string
        -text: string
        +getBullishColor()
        +getBearishColor()
        +getGridColor()
        +getBackgroundColor()
    }

    class Config {
        +discordToken: string
        +discordChannelId: string
        +tvWebhookSecret: string
        +tvWebhookPort: number
        +primarySymbols: Array
        +watchlist: Array
        +minVolume: number
        +fiboTimeframe: string
        +validate()
    }

    DataBuffer --> CircularBuffer
    DiscordReporter --> Config
    ChartGenerator --> ThemeConfig
    AlertFilter --> Config
```

### ERD (Entity Relationship Diagram)

#### Data Model
```mermaid
erDiagram
    ALERT ||--o| SYMBOL : "belongs to"
    ALERT ||--o| INTERVAL : "has"
    ALERT {
        string id PK
        string symbol FK
        string interval FK
        float price
        string message
        datetime timestamp
        string direction
        float confidence
    }

    SYMBOL {
        string symbol PK
        string name
        int precision
        boolean isPrimary
        datetime createdAt
        datetime updatedAt
    }

    INTERVAL {
        string interval PK
        string description
        int minutes
    }

    DAILY_LEVELS ||--|| SYMBOL : "for"
    DAILY_LEVELS {
        string symbol PK,FK
        date date PK
        float tdo
        float dailyOpen
        float dailyHigh
        float dailyLow
        float pdl
        float pdh
        float pwl
        float pwh
        float mondayOpen
        float mondayHigh
        float mondayLow
        datetime createdAt
    }

    SIGNAL ||--|| SYMBOL : "for"
    SIGNAL ||--|| DIRECTION : "has"
    SIGNAL {
        string id PK
        string symbol FK
        string direction FK
        float entry
        float sl
        float tp1
        float tp2
        float tp3
        float rr1
        float rr2
        float rr3
        string deviationZone
        string confidence
        datetime timestamp
    }

    DIRECTION {
        string direction PK
        string description
    }

    FIBO_LEVEL ||--|| SYMBOL : "for"
    FIBO_LEVEL {
        string id PK
        string symbol FK
        float swingHigh
        float swingLow
        float level23_6
        float level38_2
        float level50
        float level61_8
        float level78_6
        datetime calculatedAt
    }

    SR_ZONE ||--|| SYMBOL : "for"
    SR_ZONE {
        string id PK
        string symbol FK
        float price
        string type "support|resistance"
        float strength
        string method "pivot|volume|ma|fractal"
        datetime detectedAt
    }

    ALERT ||--o| SIGNAL : "generates"
    DAILY_LEVELS ||--o| SIGNAL : "includes"
    FIBO_LEVEL ||--o| SIGNAL : "uses"
    SR_ZONE ||--o| SIGNAL : "uses"
```

#### Database Schema
```mermaid
erDiagram
    USER ||--o{ BOT_CONFIG : "owns"
    BOT_CONFIG {
        string id PK
        string userId FK
        string discordToken
        string channelId
        datetime createdAt
    }

    USER {
        string userId PK
        string username
        string email
        datetime createdAt
    }

    WATCHLIST ||--o{ SYMBOL : "contains"
    WATCHLIST {
        string id PK
        string name
        boolean isDefault
    }

    WATCHLIST_ITEM {
        string watchlistId PK,FK
        string symbol PK,FK
        int priority
    }

    ALERT_HISTORY ||--|| SYMBOL : "for"
    ALERT_HISTORY {
        string id PK
        string symbol FK
        string type
        string message
        datetime sentAt
        boolean success
    }
```

### User Journey Diagram

```mermaid
flowchart TD
    START[User receives TradingView alert] --> CHECK{Is symbol in watchlist?}
    CHECK -->|No| SKIP[Skip alert]
    CHECK -->|Yes| VOLUME{Volume > min threshold?}
    VOLUME -->|No| SKIP
    VOLUME -->|Yes| LIQUIDITY{Has sufficient liquidity?}
    LIQUIDITY -->|No| SKIP
    LIQUIDITY -->|Yes| COOLDOWN{In cooldown period?}
    COOLDOWN -->|Yes| WAIT[Wait for cooldown]
    COOLDOWN -->|No| ANALYZE[Analyze market data]
    
    ANALYZE --> FIBO{Price at Fibo level?}
    FIBO -->|No| MONITOR[Continue monitoring]
    FIBO -->|Yes| SR{Confluence with S/R zone?}
    
    SR -->|No| INFO[Send info alert]
    SR -->|Yes| SIGNAL{Strong signal?}
    
    SIGNAL -->|No| WARNING[Send warning alert]
    SIGNAL -->|Yes| GENERATE[Generate signal plan]
    
    GENERATE --> CALC_RR[Calculate RR ratio]
    CALC_RR --> DEV_ZONE{Identify deviation zone}
    DEV_ZONE --> CONFIDENCE{Calculate confidence}
    
    CONFIDENCE --> FORMAT[Format signal report]
    FORMAT --> CHART[Generate chart image]
    CHART --> DISCORD[Send to Discord]
    
    DISCORD --> USER[User receives notification]
    USER --> ACTION{User action}
    ACTION -->|Review| REVIEW[Review chart & levels]
    ACTION -->|Ignore| END[End]
    ACTION -->|Execute| TRADE[Execute trade]
    
    REVIEW --> DECISION{Decision}
    DECISION -->|Long| LONG[Enter long position]
    DECISION -->|Short| SHORT[Enter short position]
    DECISION -->|No trade| END
    
    LONG --> MONITOR
    SHORT --> MONITOR
    TRADE --> MONITOR
    
    SKIP --> END
    WARNING --> END
    INFO --> END
    WAIT --> END
```

### User Flow by Persona

#### Trader Journey (BTC/Gold Focus)
```mermaid
flowchart LR
    A[Configure bot settings] --> B[Set watchlist: BTC, Gold]
    B --> C[Set risk parameters]
    C --> D[Bot monitors market 24/7]
    D --> E[Receive high-confidence signal]
    E --> F[Review chart with Fibo/S/R]
    F --> G[Check TDO, PDL, PDH levels]
    G --> H[Verify RR ratio 1:2+]
    H --> I{Decision}
    I -->|Approve| J[Execute trade]
    I -->|Reject| K[Ignore signal]
    J --> L[Set SL/TP]
    K --> D
    L --> M[Monitor position]
    
    M --> N{User queries}
    N -->|/SR| O[Check Support/Resistance]
    N -->|/PriceLevel| P[Check price levels]
    N -->|/History timestamp| Q[Check previous chart/plan]
    N -->|/Risk portfolio| R[Check portfolio risk]
    
    O --> S[View S/R zones]
    P --> S
    Q --> S
    R --> S
    
    S --> T[Analyze exposure]
    T --> U[Adjust position if needed]
    U --> D
```

#### Altcoin Trader Journey
```mermaid
flowchart LR
    A[Enable altcoin filter] --> B[Set volume threshold: $50M+]
    B --> C[Set liquidity filter]
    C --> D[Bot scans top 20 alts]
    D --> E{Volume/Liquidity pass?}
    E -->|No| SKIP[Skip coin]
    E -->|Yes| F[Analyze Fibo + S/R]
    F --> G{Signal quality?}
    G -->|Low| SKIP
    G -->|Medium| H[Send info alert]
    G -->|High| I[Send signal alert]
    H --> J[Review & decide]
    I --> J
    J --> K[Trade or ignore]
    K --> D
    SKIP --> D
```

#### Admin/Operator Journey
```mermaid
flowchart LR
    A[Deploy bot] --> B[Configure .env]
    B --> C[Start bot with PM2]
    C --> D[Monitor health endpoint]
    D --> E{Health check}
    E -->|OK| F[Check metrics]
    E -->|Failed| G[Check logs]
    F --> H{Any issues?}
    H -->|No| I[Review daily reports]
    H -->|Yes| G
    G --> J[Debug & fix]
    J --> C
    I --> K[Check alert history]
    K --> L[Verify signal quality]
    L --> M[Adjust parameters if needed]
    M --> C
```

### User Touchpoints

```mermaid
flowchart TD
    subgraph "User Interaction Points"
        TV[TradingView Alert] -->|1. Trigger| WH[Webhook]
        WH -->|2. Process| BOT[Bot Engine]
        BOT -->|3. Analyze| ENGINE[Analysis Engine]
        ENGINE -->|4. Generate| CHART[Chart Image]
        ENGINE -->|5. Format| REPORT[Signal Report]
        CHART -->|6. Send| DISCORD[Discord]
        REPORT -->|7. Send| DISCORD
        DISCORD -->|8. Notify| USER[User]
        USER -->|9. Review| PHONE[Mobile/Desktop]
        USER -->|10. Decide| ACTION[Trade/Ignore]
        USER -->|11. Query /SR| SR_CMD[Support/Resistance]
        USER -->|12. Query /PriceLevel| PL_CMD[Price Levels]
        USER -->|13. Query /History timestamp| HIST_CMD[Historical Chart]
        USER -->|14. Query /Risk portfolio| RISK_CMD[Portfolio Risk]
    end
    
    subgraph "Backend Processing"
        BOT --> BUF[Data Buffer]
        BOT --> DB[(Database)]
        ENGINE --> FIBO[Fibo Calculator]
        ENGINE --> SR[S/R Detector]
        ENGINE --> SIGNAL[Signal Generator]
    end
    
    subgraph "User Feedback Loop"
        ACTION --> RESULT[Trade Outcome]
        RESULT --> REVIEW[Review performance]
        REVIEW --> ADJUST[Adjust settings]
        ADJUST --> BOT
        
        SR_CMD --> ANALYSIS[Market Analysis]
        PL_CMD --> ANALYSIS
        HIST_CMD --> ANALYSIS
        RISK_CMD --> ANALYSIS
        
        ANALYSIS --> USER
    end
```

### Emotional Journey Curve

```mermaid
flowchart LR
    A[Setup: Confident] --> B[First alert: Excited]
    B --> C[First signal: Curious]
    C --> D[First trade: Anxious]
    D --> E[First win: Happy]
    E --> F[Series of wins: Confident]
    F --> G[First loss: Concerned]
    G --> H{Learning phase}
    H -->|Understand| I[Calm & systematic]
    H -->|Frustrated| J[Disable bot]
    I --> K[Consistent profits: Trust]
    J --> END[Stop using]
    K --> L[Scale up: Successful]
```

---

## SR Alert Testing Plan (Binance → Internal → Discord)

### Objective
Bangun dan uji sistem deteksi Support/Resistance (S/R) pada **Lower Time Frame (LTF)** menggunakan data harga real dari **Binance API**, validasi secara internal (tanpa Discord) terlebih dahulu, kemudian integrasikan ke Discord jika hasil internal memuaskan.

### Scope
- **Data Source**: Binance REST API (`/api/v3/klines`) untuk data OHLC LTF (1m, 5m, 15m)
- **Analysis**: Deteksi S/R zone, swing high/low, dan trigger harga menyentuh level
- **Output Awal**: Internal alert (console + file log) untuk validasi algoritma
- **Output Akhir**: Discord embed alert setelah internal testing lolos
- **Coverage**: Multi-coin scan (watchlist Binance USDT pair)

---

### Phase SR-1: Data Foundation (Binance Integration)

| Priority | Task | Dependencies | Risk |
|----------|------|--------------|------|
| P0 | Binance REST client (fetch klines LTF) | None | LOW |
| P0 | Symbol watchlist management (USDT pairs) | None | LOW |
| P1 | OHLC data normalization + validation | P0 | LOW |
| P1 | Rate limit handling + retry | P0 | MEDIUM |
| P2 | Error fallback (mock data) | P1 | LOW |

#### Task SR-1.1: Binance REST Client
- **File**: `src/adapters/binance.js`
- **Endpoint**: `GET /api/v3/klines?symbol={SYMBOL}&interval={1m|5m|15m}&limit=100`
- **Return**: Array of `{ time, open, high, low, close, volume }`
- **Config**: `BINANCE_API_URL` (default: `https://api.binance.com/api/v3`), `BINANCE_REQUEST_TIMEOUT_MS`

#### Task SR-1.2: Symbol Watchlist
- **File**: `src/core/symbols.js`
- **Default Watchlist**: Top 30 USDT pairs by volume (BTC, ETH, BNB, SOL, XRP, ADA, DOGE, DOT, MATIC, LTC, dll)
- **Config**: `SR_WATCHLIST` (comma-separated), `SR_SCAN_INTERVAL_MS` (default: 30000)

---

### Phase SR-2: S/R Detection Engine (LTF)

| Priority | Task | Dependencies | Risk |
|----------|------|--------------|------|
| P0 | Swing high/low detection (LTF) | SR-1 | MEDIUM |
| P0 | Pivot point calculation (daily + weekly) | SR-1 | LOW |
| P1 | Volume profile level detection | SR-1 | MEDIUM |
| P1 | S/R zone clustering + tolerance | P0 | MEDIUM |
| P2 | ATR-based noise filtering | P0 | LOW |

#### Task SR-2.1: Swing Detection Algorithm
- **File**: `src/analysis/swing.js`
- **Logic**:
  1. Ambil N candle terakhir (default 50 untuk 5m, 100 untuk 1m)
  2. Deteksi swing high: high[i] > high[i-1] && high[i] > high[i+1]
  3. Deteksi swing low: low[i] < low[i-1] && low[i] < low[i+1]
  4. Filter dengan ATR: swing harus > 1.5x ATR untuk menghindari noise
  5. Kembalikan array `{ price, type: 'high'|'low', time, strength }`

#### Task SR-2.2: Pivot Points
- **File**: `src/analysis/pivot.js`
- **Daily Pivot**: R3, R2, R1, PP, S1, S2, S3
- **Weekly Pivot**: R3, R2, R1, PP, S1, S2, S3 (untuk konteks SR lebih kuat)
- **Formula Classic**: PP = (high + low + close) / 3

#### Task SR-2.3: Volume Profile
- **File**: `src/analysis/volume.js`
- **POC (Point of Control)**: Price dengan volume terbanyak dalam window
- **LVN (Low Volume Node)**: Area dengan volume rendah (potensi break cepat)
- **HVN (High Volume Node)**: Area dengan volume tinggi (support/resistance kuat)

#### Task SR-2.4: Zone Clustering
- **File**: `src/analysis/zones.js`
- **Logic**:
  1. Kumpulkan semua level (swing, pivot, volume)
  2. Cluster level dalam tolerance 0.3% - 0.5%
  3. Hitung strength berdasarkan confluence count
  4. Kembalikan sorted zones: `{ price, type, strength, methods: ['swing','pivot','volume'] }`

---

### Phase SR-3: Alert Trigger & Internal Testing

| Priority | Task | Dependencies | Risk |
|----------|------|--------------|------|
| P0 | Price proximity checker | SR-2 | LOW |
| P0 | Alert cooldown + deduplication | SR-2 | LOW |
| P1 | Internal alert formatter (console/file) | SR-2 | LOW |
| P1 | Multi-coin scan loop | SR-2 | MEDIUM |
| P2 | Historical backtest validation | SR-2 | HIGH |

#### Task SR-3.1: Proximity Checker
- **File**: `src/analysis/trigger.js`
- **Logic**:
  1. Fetch current price dari Binance ticker
  2. Cek jarak harga ke setiap S/R zone
  3. Trigger alert jika jarak <= 0.2% (near level)
  4. Trigger signal jika harga menyentuh/menembus level dengan volume konfirmasi

#### Task SR-3.2: Internal Alert Output
- **File**: `src/adapters/console.js` (NEW)
- **Format**:
  ```
  [SR ALERT] BTCUSDT 5m
  Price: $67,250.00
  Nearest Resistance: $67,400.00 (0.22% above) - STRONG (swing + pivot confluence)
  Nearest Support: $66,800.00 (0.67% below) - MEDIUM (volume POC)
  Trigger: Price approaching resistance zone
  ```
- **Output**: Console + file `logs/sr-alerts.log` (append mode)

#### Task SR-3.3: Multi-Coin Scanner
- **File**: `src/analysis/scanner.js`
- **Loop**: Setiap `SR_SCAN_INTERVAL_MS` (default 30 detik)
- **Process**:
  1. Ambil watchlist aktif
  2. Untuk setiap coin: fetch klines + current price
  3. Hitung S/R zones
  4. Cek proximity trigger
  5. Log alert jika trigger
- **Concurrency**: Max 5 parallel requests ke Binance untuk avoid rate limit

---

### Phase SR-4: Internal Validation Test Suite

| Priority | Task | Dependencies | Risk |
|----------|------|--------------|------|
| P0 | Unit test: swing detection | SR-2 | LOW |
| P0 | Unit test: pivot calculation | SR-2 | LOW |
| P0 | Unit test: zone clustering | SR-2 | MEDIUM |
| P1 | Integration test: Binance fetch + S/R | SR-1, SR-2 | MEDIUM |
| P1 | Integration test: scanner loop | SR-3 | MEDIUM |
| P2 | Backtest: accuracy S/R detection | SR-2 | HIGH |

#### Task SR-4.1: Unit Tests
- **File**: `test/swing.test.js`, `test/pivot.test.js`, `test/zones.test.js`
- **Coverage**: 80%+ pada logic S/R detection
- **Fixture**: Mock klines data (static array) untuk deterministic testing

#### Task SR-4.2: Integration Tests
- **File**: `test/scanner.test.js`
- **Flow**:
  1. Fetch real data BTCUSDT 5m dari Binance
  2. Run swing detection
  3. Assert ada swing high/low yang valid
  4. Assert zone clustering menghasilkan min 3 level
  5. Assert proximity checker mendeteksi level terdekat

#### Task SR-4.3: Backtest Validation
- **File**: `test/backtest-sr.test.js`
- **Logic**:
  1. Ambil 100 candle historis
  2. Hitung S/R zones pada tiap 20 candle (rolling window)
  3. Cek berapa % level yang benar-benar menjadi support/resistance (harga rebound/reject)
  4. Target akurasi: > 65% untuk zona kuat (strength >= 3 confluence)

---

### Phase SR-5: Discord Integration (After Internal Pass)

| Priority | Task | Dependencies | Risk |
|----------|------|--------------|------|
| P0 | Discord embed formatter untuk SR alert | SR-3 | LOW |
| P0 | Discord command `/srscan` untuk manual trigger | SR-3 | LOW |
| P1 | Auto-alert Discord channel | SR-3 | MEDIUM |
| P1 | Alert priority (info vs signal) | SR-3 | LOW |
| P2 | Image chart dengan S/R overlay | SR-2 | MEDIUM |

#### Task SR-5.1: Discord Embed Format
```json
{
  "title": "SR Alert - BTCUSDT (5m)",
  "color": 0x26a69a,
  "fields": [
    { "name": "Price", "value": "$67,250.00", "inline": true },
    { "name": "Nearest Resistance", "value": "$67,400.00 (0.22%)\nStrength: STRONG", "inline": true },
    { "name": "Nearest Support", "value": "$66,800.00 (0.67%)\nStrength: MEDIUM", "inline": true }
  ],
  "footer": "Trigger: Price approaching resistance | Source: Binance LTF"
}
```

#### Task SR-5.2: Slash Command
- `/srscan <symbol>` - Manual scan S/R untuk coin tertentu
- `/srwatchlist` - Lihat watchlist aktif dan status S/R terbaru
- `/sroff` / `/sron` - Toggle scanner

---

### Execution Order

1. **Week 1**: SR-1 (Binance data) + SR-2 (S/R engine)
2. **Week 2**: SR-3 (alert trigger) + SR-4 (internal testing)
3. **Week 3**: SR-5 (Discord integration) after internal validation passes

### Stop Criteria (Internal Testing)
- [ ] 80%+ unit test pass rate pada S/R detection
- [ ] Integration test: fetch 5 coin, detect S/R zones tanpa error
- [ ] Backtest: akurasi S/R detection >= 60% pada data historis
- [ ] Zero crash dalam 1 jam continuous scan (30 detik interval)
- [ ] Alert false positive rate < 30% (visual validation manual 100 alert)

### Rollback Criteria
- Binance API rate limit terlalu ketat (>429 frequent) → gunakan cache + fallback
- S/R detection akurasi < 50% → revisit swing detection + ATR filter
- Multi-coin scan timeout (>5 detik per coin) → kurangi watchlist + increase concurrency gap

### File Structure Target
```
src/
  adapters/
    binance.js          # NEW - Binance REST client
    console.js          # NEW - Internal alert output
  analysis/
    swing.js            # NEW - Swing high/low detection
    pivot.js            # NEW - Pivot point calculation
    volume.js           # NEW - Volume profile (POC/LVN/HVN)
    zones.js            # NEW - S/R zone clustering
    trigger.js          # NEW - Proximity + trigger logic
    scanner.js          # NEW - Multi-coin scan loop
test/
  swing.test.js         # NEW
  pivot.test.js         # NEW
  zones.test.js         # NEW
  scanner.test.js       # NEW
  backtest-sr.test.js   # NEW
```

---

## Post-MVP Command Roadmap

### Phase 2 Commands (After MVP)

