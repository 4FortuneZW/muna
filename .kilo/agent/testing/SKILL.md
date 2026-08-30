---
name: testing
description: Testing Muna Development Trade - install, jalankan test suite (node:test), smoke run bot, dan verifikasi TradingView tidak pakai API token. Gunakan saat mengubah src/, sebelum commit, atau saat audit keamanan kredensial.
version: 1.0.0
---

# Testing — Muna Development Trade

Skill untuk menguji project ini secara offline (tanpa kredensial asli / tanpa jaringan Discord).

## Command

```bash
npm install        # proses instalasi (discord.js + dotenv saja, tanpa SDK TV)
npm test           # test suite node:test bawaan Node (zero-dependency)
npm start          # jalankan bot (butuh .env DISCORD_TOKEN valid)
npm run dev        # hot reload
npm run tv:test    # simulasi alert TradingView → webhook bot → channel Discord
npm run logs:eval  # evaluasi log produksi: ringkasan, statistik, top masalah + rekomendasi
node scripts/diag-discord.mjs   # diagnosa: guild tergabung, channel teks, viewable
```

## Loop Evaluasi Log (penting untuk iterasi)

1. Jalankan bot/simulasi → log JSON-lines ke `logs/bot.log` (warn/error juga ke `logs/error.log`).
2. `npm run logs:eval` → baca "Top Masalah" + "Rekomendasi Otomatis" → perbaiki kode/config sesuai hint.
3. Ulangi. Field sensitif (token/secret) otomatis direduksi `[REDACTED]` — aman dibaca agent.
4. Log test terisolasi (preload `test/setup.mjs` set `LOG_DIR` ke tmp) — log produksi tidak tercemar.

## Lingkup Test (test/)

| File | Yang dijamin |
|---|---|
| `engine.test.js` | Event bus: boot/start adapter, shutdown, command registry, komunikasi antar-adapter HANYA via event |
| `config.test.js` | `.env` lengkap → config benar; kosong → exit 1; **TV tidak punya field API token** |
| `tradingview.test.js` | `tv:chart:request` → `tv:chart:update`; `tv:alert` → relay `discord:notify`; timer start/stop; **source bebas token/API key** |
| `discord.test.js` | Adapter bisa dikonstruksi offline; tidak mengimpor adapter lain |
| `commands.test.js` | `ping` & `chart` via registry |
| `integration.test.js` | UC-1..UC-4 dari `docs/USE-CASES.md`: !ping, !chart, webhook TV → notify, webhook tanpa secret ditolak 401 |

## Aturan Verifikasi Kunci

1. **TradingView tanpa API token (wajib):** TradingView chart automation hanya membaca simbol & interval publik (`TV_CHART_SYMBOL`, `TV_CHART_INTERVAL`) dan webhook tervalidasi secret (`TV_WEBHOOK_SECRET`). Jangan pernah menambah import SDK TV, API key, atau bearer token di `src/adapters/tradingview.js`. Tes `tradingview.test.js` akan gagal bila pola `/token|apikey|authorization|bearer/i` muncul di source.
2. **Kredensial hanya via `.env`:** tes config menjamin fail-fast (exit 1) bila `DISCORD_TOKEN`/`DISCORD_CLIENT_ID` kosong. Jangan log nilai token.
3. **Isolasi adapter:** satu adapter tidak boleh impor adapter lain (tes `discord.test.js`).

## Live Test (butuh jaringan + bot ter-invite ke guild)

1. Invite bot via OAuth2 URL (`permissions=3072` = View Channels + Send Messages), cek dengan `node scripts/diag-discord.mjs` sampai guild muncul.
2. `npm start` — sukses = `[discord] Login sebagai ...`, `[engine] Ready: ...`, `[tradingview] Webhook alert: POST http://localhost:8788/webhook/tv`.
3. Ketik `!ping` di Discord (UC-1), `!chart` (UC-2).
4. `npm run tv:test "pesan"` (UC-3) — cek log `[discord] Alert terkirim ke channel ...` dan pesan muncul di channel.

Gagal login dengan token dummy adalah perilaku benar (fail-fast), bukan bug. Jika `Tidak ada channel default`, bot belum tergabung di guild — jalankan diag.

## Referensi Skill Eksternal

- `testmu-ai/vitest-skill` & `testmu-ai/jest-skill` ([VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-agent-skills)) — bila migrasi ke Vitest/Jest.
- `anthropics/webapp-testing` — untuk menguji endpoint webhook TV (FR-9) via Playwright.
