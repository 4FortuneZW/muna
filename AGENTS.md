# AGENTS.md — Muna Development Trade

## Project Overview
Muna Development Trade: arsitektur bot multi-platform yang menghubungkan **Discord** dan **TradingView Chart Automation** melalui satu core engine terpusat. Nama bot: **Muna**.

```
                    ┌──────────────────────────┐
                    │   Muna Development Trade │
                    │   (core/engine.js)       │
                    │   - event bus            │
                    │   - command registry     │
                    │   - config loader (.env) │
                    └────────┬────────┬────────┘
                             │        │
              ┌──────────────┘        └──────────────┐
              ▼                                      ▼
     ┌─────────────────┐                   ┌──────────────────────┐
     │ Discord Adapter │                   │ TradingView Adapter  │
     │ (discord.js)    │◄──── alerts ─────►│ (chart automation)   │
     └─────────────────┘                   └──────────────────────┘
```

## Struktur
```
.
├── AGENTS.md              # file ini — panduan untuk agent
├── .env                   # kredensial (JANGAN commit)
├── .env.example           # template kredensial
├── package.json
├── src/
│   ├── index.js           # entry point, boot engine
│   ├── core/
│   │   ├── engine.js      # central engine + event bus
│   │   └── config.js      # loader .env + validasi
│   ├── adapters/
│   │   ├── discord.js     # adapter Discord
│   │   └── tradingview.js # adapter TradingView (placeholder automation)
│   └── commands/          # command registry per-platform
├── test/                  # test suite node:test (engine, config, adapters, commands)
└── .kilo/
    ├── agent/             # agent skill kustom (inspeksi file, riset web, testing, orchestration)
    │   ├── testing/       # test suite, verifikasi, log evaluation
    │   ├── plan-executor/ # eksekusi plan.md fase/task berurutan
    │   ├── review-executor/ # review cycle: test, log eval, regression, security
    │   └── orchestrator/  # orchestrate plan-executor + review-executor
    ├── run-script.sh
    ├── setup-script.sh
    └── agent-manager.json # state Agent Manager (jangan edit manual)
```

## Commands
- `npm start` — jalankan bot engine
- `npm run dev` — jalankan dengan node --watch (hot reload)
- `npm test` — test suite `node:test` offline (tanpa kredensial); termasuk verifikasi TradingView tanpa API token; log test terisolasi via `test/setup.mjs` (LOG_DIR ke tmp)
- `npm run tv:test "pesan"` — simulasi alert TradingView → webhook bot → Discord
- `npm run logs:eval` — evaluasi `logs/bot.log`: ringkasan level, statistik command, delivery alert, top masalah + rekomendasi perbaikan
- `node scripts/diag-discord.mjs` — diagnosa guild/channel Discord bot

## Plan Versioning
`plan.md` menggunakan versioning otomatis via git pre-commit hook:

- **Hook**: `.git/hooks/pre-commit` (main repo hooks directory)
- **Versi**: `v<patch>-<YYYYMMDD>` di YAML front matter `plan.md`
- **Changelog**: `CHANGELOG.md` di-root repo, di-append otomatis setiap commit
- **Instalasi hook**: `chmod +x .git/hooks/pre-commit`
- **First run**: Buat `CHANGELOG.md` saat first commit yang modify `plan.md`

## Konvensi
- Node.js ESM (`"type": "module"`).
- Semua kredensial WAJIB lewat `.env`, tidak pernah hardcode.
- Adapter platform tidak boleh saling impor langsung; komunikasi via event bus di `core/engine.js`.
- Nama event bus: `discord:ready`, `discord:message`, `tv:alert`, `tv:chart:update`.
- Bahasa komentar/response ke user: Indonesia.

## Keamanan
- `.env` sudah ada di `.gitignore`. Jangan pernah log token.
- Jika token bocor di chat/log, regenerasi di Discord Developer Portal.

## Obsidian & Mermaid.js

Project ini support Obsidian vault dan Mermaid.js diagram rendering:

- **Vault**: Clone repo ke Obsidian vault folder; `plan.md` dan dokumentasi auto-render diagram Mermaid
- **Mermaid**: Semua fenced code block ` ```mermaid ` akan render sebagai diagram interaktif di Obsidian
- **Live Preview**: Install Obsidian "Mermaid.js" plugin atau gunakan Community Plugins → "Mermaid" untuk render real-time
- **Editor**: Diagram arsitektur di AGENTS.md (baris 6-21) menggunakan Mermaid syntax; update dengan editor Mermaid online jika perlu

### Contoh Mermaid Block
\`\`\`mermaid
flowchart TD
    A[Discord] --> B[Muna Engine]
    B --> C[TradingView]
\`\`\`

### Tips
- Obsidian graph view dapat memvisualisasikan link antar file `plan.md`, `AGENTS.md`, dan changelog
- Vault backup: commit reguler memastikan history aman di git
