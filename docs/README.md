# Muna Development Trade — Dokumentasi

Dokumentasi proyek dalam format Obsidian vault. Semua diagram menggunakan Mermaid.js dan bisa dirender langsung di Obsidian dengan plugin Mermaid.

## 📚 Dokumen Utama

- [[AGENTS.md]] — Panduan agent, konvensi, dan arsitektur sistem
- [[plan.md]] — Roadmap MVP, task list, dan diagram alur
- [[PRD]] — Product Requirements Document
- [[USE-CASES]] — Use case dan test matrix
- [[CHART_INTEGRATION_PLAN]] — Rencana integrasi chart BTCUSD 5m

## 📊 Diagram Arsitektur

```mermaid
flowchart TD
    A[Discord Adapter] -->|alerts| B[Muna Engine<br/>core/engine.js]
    B -->|commands| A
    B -->|chart automation| C[TradingView Adapter]
    C -->|webhook alerts| B
    B -->|notify| A
```

### Diagram Detail

| Diagram | File | Deskripsi |
|---------|------|-----------|
| Arsitektur Sistem | [[obsidian/architecture]] | Hub-and-spoke dengan event bus |
| Struktur Proyek | [[obsidian/project-structure]] | Tree view src/, test/, docs/ |
| Roadmap | [[obsidian/project-roadmap]] | 6 fase MVP development |
| Plan Versioning | [[obsidian/plan-versioning]] | Git hook + CHANGELOG.md flow |
| System Flow | [[obsidian/system-flow]] | Alur boot engine, adapter, scanner, DB |
| User Flow | [[obsidian/user-flow]] | Alur command Discord & alert TradingView |
| Data Flow | [[obsidian/data-flow]] | Sumber data: Binance, Yahoo Finance, TV webhook |
| Scanner Flow | [[obsidian/scanner-flow]] | Alur S/R scanner, proximity, XAU movement |

## 🔗 Referensi Cepat

### Event Bus
- `discord:ready` — Discord login success
- `discord:message` — Pesan user Discord
- `tv:alert` — Alert TradingView webhook
- `tv:chart:update` — Update chart automation
- `discord:notify` — Kirim notifikasi ke Discord

### Commands
- `!ping` — Cek bot aktif
- `!chart` — Minta update chart TradingView
- `/sr` — Support/Resistance levels (slash command)
- `/pricelevel` — Analisis level harga
- `/risk` — Analisis risiko portfolio

### Scripts
- `npm start` — Jalankan bot engine
- `npm run dev` — Hot reload dengan node --watch
- `npm test` — Test suite offline
- `npm run tv:test` — Simulasi alert TV → Discord
- `npm run logs:eval` — Evaluasi log produksi

## 🗂️ Struktur Folder

```mermaid
flowchart TB
    ROOT["Muna Development Trade"]
    ROOT --> SRC["src/"]
    ROOT --> TEST["test/"]
    ROOT --> DOCS["docs/"]
    ROOT --> CHARTS["charts/"]
    ROOT --> LOGS["logs/"]
    ROOT --> SCRIPTS["scripts/"]
    ROOT --> KILO[".kilo/"]

    SRC --> CORE["core/<br/>engine.js, config.js"]
    SRC --> ADAPTERS["adapters/<br/>discord.js, tradingview.js, binance.js, xau.js, console.js"]
    SRC --> COMMANDS["commands/<br/>index.js, router.js, analysis.js"]
    SRC --> ANALYSIS["analysis/<br/>scanner, fibo, sr, pivot, swing, volume, trigger, pip, zones"]
    SRC --> UTILS["utils/<br/>chart-generator.js"]

    DOCS --> OBSIDIAN["obsidian/<br/>.mmd diagrams"]
    DOCS --> PRD_DOC["PRD.md"]
    DOCS --> USE_CASES["USE-CASES.md"]
    DOCS --> CHART_PLAN["CHART_INTEGRATION_PLAN.md"]
```

## 💡 Tips Obsidian

1. **Graph View**: Buka Graph View untuk melihat hubungan antar dokumen
2. **Mermaid Plugin**: Install plugin "Mermaid.js" untuk render diagram real-time
3. **Vault Setup**: Clone repo ke folder Obsidian vault untuk akses penuh
4. **Live Preview**: Diagram akan update otomatis saat edit Markdown

## 🔄 Changelog

Lihat [[CHANGELOG]] untuk riwayat perubahan versi.
