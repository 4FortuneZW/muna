# Use Cases & Test Matrix — Muna Development Trade

Referensi PRD: `docs/PRD.md` (§4 FR, §7 kontrak event). Semua UC terverifikasi otomatis via `npm test` dan live via `npm start` + `npm run tv:test`.

## UC-1 — Cek Bot Aktif (`!ping`)

| Aspek | Nilai |
|---|---|
| Aktor | User Discord (trader) |
| Prakondisi | Bot online di guild, `MESSAGE CONTENT INTENT` aktif |
| Alur | User ketik `!ping` → DiscordAdapter emit `discord:message` → router jalankan handler `ping` → emit `discord:reply` → bot balas `Pong! Muna aktif.` |
| Kriteria terima | Balasan muncul di channel yang sama ≤2 detik |
| Test | `test/integration.test.js` (UC-1), live: ketik `!ping` di Discord |

## UC-2 — Minta Update Chart (`!chart`)

| Aspek | Nilai |
|---|---|
| Aktor | User Discord (trader) |
| Prakondisi | Bot online; `TV_CHART_SYMBOL` terisi |
| Alur | `!chart` → router → handler `chart` emit `tv:chart:request` → TradingViewAdapter emit `tv:chart:update` (snapshot placeholder) + bot balas konfirmasi `Minta update chart ... dikirim.` |
| Kriteria terima | Balasan konfirmasi muncul; event `tv:chart:update` berisi simbol & interval dari config |
| Test | `test/integration.test.js` (UC-2 + pesan tanpa prefix diabaikan) |

## UC-3 — Alert TradingView → Discord (webhook, tanpa API token)

| Aspek | Nilai |
|---|---|
| Aktor | TradingView (webhook alert) |
| Prakondisi | Bot online; webhook server jalan di `TV_WEBHOOK_PORT` (default 8788); secret `TV_WEBHOOK_SECRET` diketahui TV |
| Alur | `POST /webhook/tv` header `x-tv-secret` → valid → emit `tv:alert` → relay `discord:notify` → DiscordAdapter kirim `[TV] SYMBOL (interval): pesan` ke channel default/config |
| Kriteria terima | HTTP 200 `{ok:true}`; pesan alert muncul di channel Discord |
| Test | `test/integration.test.js` (UC-3); live: `npm run tv:test` |
| Setup di TradingView | Alert → Notifications → Webhook URL `http://<host>:8788/webhook/tv`, message JSON `{"message":"{{ticker}} {{close}}"}`; secret dikirim manual via header `x-tv-secret` (tool relay/tunnel bila TV tidak bisa kirim header) |

## UC-4 — Webhook Tanpa Secret Valid (negative)

| Aspek | Nilai |
|---|---|
| Aktor | Penyerang / request tanpa auth |
| Alur | `POST /webhook/tv` dengan `x-tv-secret` salah → 401, event `tv:alert` TIDAK dipancarkan |
| Kriteria terima | 401 + tidak ada pesan di Discord |
| Test | `test/integration.test.js` (UC-4) |

## Cara Uji Live (end-to-end)

```bash
npm install            # proses instalasi
npm test               # 20 test offline (tanpa kredensial/jaringan)
npm start              # boot bot: login Discord + webhook TV
npm run tv:test        # simulasi alert TV → cek channel Discord
```

Catatan: `TV_WEBHOOK_PORT=0` dipakai di test untuk port ephemeral; di produksi default 8788. TradingView tidak menggunakan API token sama sekali — hanya simbol publik + secret webhook (diverifikasi otomatis oleh `test/config.test.js` & `test/tradingview.test.js`).
