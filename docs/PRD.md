# PRD — Muna Development Trade

> Dokumen requirement ini dibuat mengikuti metodologi [AI for Requirements: PRD, ERD, Swimlanes, and Flows from a Simple Prompt](https://dev.to/aaronksaunders/ai-for-requirements-prd-erd-swimlanes-and-flows-from-a-simple-prompt-13al): satu ide → PRD → ERD (Mermaid) → tabel database → application flow → swimlane diagram.
>
> Semua diagram Mermaid di bawah bisa langsung ditempel ke [Mermaid Live Editor](https://mermaid.live) atau digambar ulang di Excalidraw via skill **agent-canvas** (lihat §9).

---

## 1. Ringkasan Produk

Muna Development Trade adalah arsitektur bot multi-platform yang menghubungkan **Discord** dan **TradingView Chart Automation** melalui satu core engine terpusat berbasis event bus. Adapter platform tidak pernah saling impor; semua komunikasi melewati `core/engine.js`.

| Aspek | Nilai |
|---|---|
| Nama | Muna Development Trade (bot: Muna) |
| Tipe | Bot engine (Node.js ESM, long-running process) |
| Platform saat ini | Discord (gateway), TradingView (chart automation) |
| Pola arsitektur | Hub-and-spoke + pub/sub event bus |
| Kredensial | `.env` via `core/config.js` (tidak pernah hardcode) |

## 2. Masalah & Tujuan

**Masalah:** logika bot yang menempel langsung ke satu platform sulit diperluas. Menambah Telegram/Slack berarti menyalin logika alert TradingView ke setiap platform.

**Tujuan:**
1. Satu event bus (`Engine extends EventEmitter`) sebagai satu-satunya jalur komunikasi antar adapter.
2. Menambah platform baru = menulis 1 adapter baru, tanpa menyentuh adapter lain.
3. TradingView alert otomatis sampai ke channel Discord yang benar.
4. Kontrak event eksplisit dan terdokumentasi (§7).

**Non-goal (v1):** persistensi database penuh (§5 adalah desain target), UI admin, multi-tenant SaaS.

## 3. Persona & User Story

| Persona | Story |
|---|---|
| Trader (user Discord) | "Saya ketik `!chart BTCUSDT` di Discord dan menerima update chart terbaru tanpa keluar dari server." |
| Trader (user TV) | "Alert TradingView saya otomatis dikirim ke channel Discord `#alerts`." |
| Developer | "Saya bisa menambah adapter Telegram baru hanya dengan `registerAdapter(new TelegramAdapter(engine))` dan listen event yang sama." |
| Admin server | "Saya bisa mengatur channel tujuan alert per guild tanpa redeploy bot." |

## 4. Requirement Fungsional (dari kode saat ini)

| ID | Requirement | Implementasi saat ini | Status |
|---|---|---|---|
| FR-1 | Boot engine: validasi config lalu start semua adapter | `src/index.js` → `validateConfig()` → `engine.boot()` | ✅ |
| FR-2 | Validasi kredensial dari `.env`, gagal cepat bila kosong | `src/core/config.js:2-11` | ✅ |
| FR-3 | Discord login & emit `discord:ready` | `src/adapters/discord.js:19-22` | ✅ |
| FR-4 | Pesan Discord (non-bot) di-relay sebagai `discord:message` | `src/adapters/discord.js:24-32` | ✅ |
| FR-5 | Command `ping` dan `chart` di command registry | `src/commands/index.js` | ✅ |
| FR-6 | Perintah `!chart` memicu update chart TradingView | `src/adapters/tradingview.js:12-16` | ✅ |
| FR-7 | Polling chart placeholder tiap 60s emit `tv:chart:update` | `src/adapters/tradingview.js:29-35` | ⚠️ placeholder |
| FR-8 | Alert TV diteruskan ke Discord (`tv:alert` → `discord:notify`) | `src/adapters/tradingview.js:19-21` | ⚠️ channel target belum dipetakan |
| FR-9 | Webhook TV masuk tervalidasi secret | `TradingViewAdapter.#handleWebhook` (POST /webhook/tv, header `x-tv-secret`) | ✅ |
| FR-10 | Kirim pesan ke channel Discord dari adapter | `DiscordAdapter.sendChannelMessage()` | ✅ |
| FR-11 | Konsumen `discord:notify` yang benar-benar mengirim pesan | `DiscordAdapter.#sendAlert` + channel default/config | ✅ |
| FR-12 | Persistensi guild settings & log alert | §5 | ❌ backlog |
| FR-13 | Logging terstruktur (JSON-lines) + error log + evaluasi otomatis untuk iterasi pengembangan | `src/core/logger.js`, `logs/bot.log` + `logs/error.log`, `npm run logs:eval` | ✅ |

## 5. Desain Data (target) — ERD

Entitas hanya dibutuhkan bila fitur FR-8/FR-9/FR-12 diaktifkan.

```mermaid
erDiagram
    GUILD_SETTINGS ||--o{ WATCHLIST : memiliki
    GUILD_SETTINGS ||--o{ ALERT_DELIVERY : "channel tujuan"
    WATCHLIST ||--o{ ALERT : memicu
    ALERT ||--o{ ALERT_DELIVERY : "dikirim via"
    COMMAND_LOG }o--|| GUILD_SETTINGS : "asal guild"

    GUILD_SETTINGS {
        string guild_id PK "ID guild Discord"
        string alert_channel_id "Channel tujuan alert TV"
        string prefix "Prefix command, default !"
        json enabled_features "Flag fitur per guild"
        datetime created_at
        datetime updated_at
    }
    WATCHLIST {
        int id PK
        string guild_id FK
        string user_id "Discord user yang subscribe"
        string symbol "Mis. BTCUSDT"
        string interval "Mis. 15m"
    }
    ALERT {
        int id PK
        string symbol FK
        string interval
        string condition "Mis. price crosses 100000"
        text message "Body pesan alert"
        string source "tradingview | manual"
        string status "pending | delivered | failed"
        datetime created_at
    }
    ALERT_DELIVERY {
        int id PK
        int alert_id FK
        string channel_id "Channel Discord tujuan"
        string status "sent | failed"
        int attempts
        text error "Pesan error terakhir"
        datetime sent_at
    }
    COMMAND_LOG {
        int id PK
        string guild_id FK
        string user_id
        string command "ping | chart | ..."
        json args
        string status "ok | error"
        int latency_ms
        datetime created_at
    }
```

## 6. Tabel Database (field + deskripsi)

Siap diekspor ke spreadsheet (skill `anthropics/xlsx` dari [VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-agent-skills) bisa otomatis membuat file Excel dari tabel ini).

| Tabel | Field | Tipe | Deskripsi |
|---|---|---|---|
| `guild_settings` | `guild_id` | string PK | ID guild Discord tempat bot aktif |
| `guild_settings` | `alert_channel_id` | string | Channel default tujuan alert TradingView |
| `guild_settings` | `prefix` | string | Prefix command (default `!`) |
| `guild_settings` | `enabled_features` | json | Flag fitur: `{alerts: true, chart: true, ai: false}` |
| `watchlist` | `id` | int PK | ID baris watchlist |
| `watchlist` | `guild_id` | string FK | Guild pemilik watchlist |
| `watchlist` | `user_id` | string | User Discord yang meminta pairing simbol |
| `watchlist` | `symbol` | string | Simbol market, mis. `BTCUSDT` |
| `watchlist` | `interval` | string | Timeframe, mis. `15m` |
| `alerts` | `id` | int PK | ID alert |
| `alerts` | `symbol` | string FK | Simbol yang memicu alert |
| `alerts` | `interval` | string | Timeframe alert |
| `alerts` | `condition` | string | Kondisi pemicu dari TradingView |
| `alerts` | `message` | text | Isi pesan yang diteruskan |
| `alerts` | `source` | string | Sumber: `tradingview` / `manual` |
| `alerts` | `status` | string | `pending` / `delivered` / `failed` |
| `alerts` | `created_at` | datetime | Waktu alert dibuat |
| `alert_deliveries` | `id` | int PK | ID percobaan kirim |
| `alert_deliveries` | `alert_id` | int FK | Alert yang dikirim |
| `alert_deliveries` | `channel_id` | string | Channel Discord tujuan |
| `alert_deliveries` | `status` | string | `sent` / `failed` |
| `alert_deliveries` | `attempts` | int | Jumlah percobaan retry |
| `alert_deliveries` | `error` | text | Error terakhir bila gagal |
| `alert_deliveries` | `sent_at` | datetime | Waktu terkirim |
| `command_log` | `id` | int PK | ID log |
| `command_log` | `guild_id` | string FK | Guild asal command |
| `command_log` | `user_id` | string | Eksekutor command |
| `command_log` | `command` | string | Nama command |
| `command_log` | `args` | json | Argumen command |
| `command_log` | `status` | string | `ok` / `error` |
| `command_log` | `latency_ms` | int | Durasi eksekusi |
| `command_log` | `created_at` | datetime | Waktu eksekusi |

## 7. Kontrak Event Bus (sumber kebenaran arsitektur)

Event terdaftar di `AGENTS.md` dan dipakai di `src/core/engine.js` + kedua adapter.

| Event | Emitter | Listener | Payload |
|---|---|---|---|
| `engine:ready` | `Engine.boot()` | observabilitas | `{adapters: string[]}` |
| `discord:ready` | `DiscordAdapter` | engine/tools | `{tag}` |
| `discord:message` | `DiscordAdapter` | TradingViewAdapter, command router | `{guildId, channelId, author, content}` |
| `tv:alert` | TradingViewAdapter (webhook/poller) | relay → `discord:notify` | `{symbol, interval, message, at}` |
| `tv:chart:update` | TradingViewAdapter | snapshot/notifikasi | `{symbol, interval, at}` |
| `tv:chart:request` *(v0.2)* | command `chart` | TradingViewAdapter | — |
| `discord:notify` | adapter mana pun | DiscordAdapter.#sendAlert | `{channelId?, symbol, interval, message}` |
| `discord:reply` *(v0.2)* | command router | DiscordAdapter | `{channelId, content}` |

Aturan: adapter **tidak boleh** saling impor. Satu-satunya dependency adalah `engine` (injeksi constructor).

## 8. Diagram

### 8.1 Application Flow (perspektif pengguna)

```mermaid
flowchart TD
    A[User ketik !chart di Discord] --> B{Bukan bot?}
    B -- bot/kosong --> X[Ignore]
    B -- valid --> C[DiscordAdapter emit discord:message]
    C --> D{Command router}
    D -- ping --> E[Balas Pong!]
    D -- chart --> F[TradingViewAdapter.requestChartUpdate]
    F --> G[emit tv:chart:update]
    G --> H[Snapshot chart / status]
    H --> I[emit tv:alert]
    I --> J[emit discord:notify]
    J --> K[DiscordAdapter.sendChannelMessage]
    K --> M[User menerima update chart]
    L[TV Webhook alert<br/>FR-9] --> I
```

### 8.2 Swimlane (perspektif teknis)

```mermaid
flowchart TD
    subgraph LANES["Swimlane: alur data lintas komponen"]
    direction LR
        subgraph S1["Discord Gateway / TV Webhook"]
            A1[MessageCreate event]
            A2[Kirim pesan ke channel]
            W1[POST /webhook/tv<br/>x-tv-secret]
        end
        subgraph S2["DiscordAdapter"]
            B1[emit discord:message]
            B2[sendChannelMessage]
        end
        subgraph S3["Engine core/engine.js<br/>(Event Bus)"]
            C1{dispatch event}
        end
        subgraph S4["TradingViewAdapter"]
            D1[!chart → requestChartUpdate]
            D2[emit tv:chart:update]
            D3[emit tv:alert]
            D4[relay tv:alert → discord:notify]
        end
    end
    A1 --> B1 --> C1
    C1 -- discord:message --> D1 --> D2 --> C1
    W1 --> D3 --> C1
    C1 -- tv:alert --> D4 -- discord:notify --> C1
    C1 -- discord:notify --> B2 --> A2
```

### 8.3 Data Flow Diagram (level 1)

```mermaid
flowchart LR
    U((User Discord)) -->|pesan !chart| P1[discord:message]
    W((TradingView<br/>Webhook)) -->|alert JSON| P2[tv:alert]
    P1 --> E((Event Bus\nEngine))
    P2 --> E
    E -->|tv:chart:update| S[(Snapshot\nopsional)]
    E -->|discord:notify| O1[Kirim ke #alerts]
    E -->|reply command| O2[Balas di channel]
    S -.-> O1
```

## 9. Visualisasi Data Flow via agent-canvas

[agent-canvas](https://github.com/WHQ25/agent-canvas) menggambar diagram ke Excalidraw real-time via CLI — cocok untuk membahas diagram §8 bersama stakeholder non-teknis.

**Setup (sekali):**

```bash
npx skills add WHQ25/agent-canvas --skill agent-canvas   # install skill
npm install -g @agent-canvas/cli                          # install CLI manual (opsional)
agent-canvas start                                        # buka canvas di browser
```

**Menggambar data flow §8.3 via CLI (±50 token/elemen, bukan JSON ribuan token):**

```bash
agent-canvas add-shape -t rectangle -x 60  -y 160 -l "User Discord"
agent-canvas add-shape -t rectangle -x 300 -y 40  -l "TradingView Webhook"
agent-canvas add-shape -t ellipse  -x 300 -y 160 -l "Event Bus (Engine)"
agent-canvas add-shape -t rectangle -x 560 -y 60  -l "Snapshot Chart"
agent-canvas add-shape -t rectangle -x 560 -y 160 -l "DiscordAdapter #alerts"
# perintah konektor/panah & styling: lihat SKILL.md skill agent-canvas (references/)
```

Setelah skill terpasang, cukup minta agent: *"Gambar data flow Muna Development Trade dari docs/PRD.md §8.3 ke canvas"* — skill membaca struktur kode dan menggambar otomatis. Refine dengan bahasa natural: *"jadikan event bus biru, tambah lane Telegram"*.

## 10. Skill yang Direkomendasikan

Hasil pencarian dari [aiagentskills.net](https://aiagentskills.net) dan [VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-agent-skills) (1400+ skill terkurasi):

| Skill | Sumber | Fungsi di project ini | Install |
|---|---|---|---|
| `testing` (lokal) | `.kilo/agent/testing/SKILL.md` | Test suite `node:test` offline, smoke run, verifikasi **TradingView tanpa API token** | Bawaan repo — `npm test` |
| `agent-canvas` | WHQ25/agent-canvas | Gambar data flow/architecture ke Excalidraw via CLI | `npx skills add WHQ25/agent-canvas --skill agent-canvas` |
| `discord-bot` | claude-office-skills | Setup bot Discord, slash commands, embeds, welcome/moderation, integrasi AI | [SKILL.md](https://github.com/claude-office-skills/skills/blob/HEAD/discord-bot/SKILL.md) |
| `anthropics/xlsx` | awesome-agent-skills | Ekspor tabel DB §6 ke spreadsheet untuk review stakeholder | via awesome-agent-skills |
| `anthropics/docx` | awesome-agent-skills | Ekspor PRD ini ke Word untuk klien | via awesome-agent-skills |
| `anthropics/webapp-testing` | awesome-agent-skills | Uji endpoint webhook TV (FR-9) dengan Playwright | via awesome-agent-skills |
| `testmu-ai/vitest-skill` | awesome-agent-skills | Migrasi test suite ke Vitest bila butuh mocking/coverage lanjutan | via awesome-agent-skills |

Catatan keamanan dari skill `discord-bot`: enable `MESSAGE_CONTENT_INTENT` sudah dilakukan di `src/adapters/discord.js:13`; token hanya via `.env` (sudah sesuai).

## 11. Tugas Penting (Prioritas)

| # | Task | Priority | Ref |
|---|---|---|---|
| 1 | Router command yang memakai registry `src/commands/index.js` (ping/chart lewat event, bukan hardcode di adapter) | 🔴 High | FR-5 — ✅ selesai (v0.2, `src/commands/router.js`) |
| 2 | Konsumen `discord:notify` di DiscordAdapter → `sendChannelMessage(channelId)` | 🔴 High | FR-11, FR-8 — ✅ selesai (v0.2) |
| 3 | Endpoint webhook TV `POST /webhook/tv` + validasi `TV_WEBHOOK_SECRET`, emit `tv:alert` | 🔴 High | FR-9 — ✅ selesai (v0.2) |
| 4 | Ganti polling placeholder dengan snapshot chart asli (screenshot via automation) | 🟡 Medium | FR-7 |
| 5 | Persistensi `guild_settings` + `alert_deliveries` (SQLite lebih dulu cukup) | 🟡 Medium | FR-12, §5-6 |
| 6 | Retry + logging pengiriman alert (`attempts`, `error`) | 🟡 Medium | §6 |
| 7 | Visualisasi diagram §8 ke Excalidraw via agent-canvas untuk review stakeholder | 🟢 Low | §9 |

## 12. Risiko

| Risiko | Mitigasi |
|---|---|
| Token Discord bocor di log/chat | Tidak pernah log token; regenerasi di Developer Portal (konvensi AGENTS.md) |
| Webhook TV dipanggil tanpa auth | Wajib header secret; reject + log 401 |
| Event bus jadi spaghetti saat adapter bertambah | Kontrak event §7 wajib di-update; event baru wajib terdaftar |
| Polling TV kena rate limit | Ganti ke webhook push (Task #3) |

## 13. Milestone

- **M1 (sekarang):** engine + 2 adapter + event bus jalan, command ping/chart.
- **M2:** router command + `discord:notify` consumer + webhook TV (Task #1-3).
- **M3:** persistensi SQLite + retry/log delivery (Task #5-6).
- **M4:** adapter platform ketiga (Telegram/Slack) sebagai bukti arsitektur.
