---
name: review-executor
description: Agent eksekusi review cycle untuk Muna Development Trade. Jalankan test suite, evaluasi log produksi, deteksi regresi, dan produksi laporan review. Gunakan setelah perubahan kode atau sebagai quality gate sebelum deploy.
version: 1.0.0
---

# Review Executor — Muna Development Trade

Skill untuk menjalankan review cycle: test suite, log evaluation, deteksi masalah, dan rekomendasi perbaikan.

## Invokasi

Agent ini di-trigger oleh `orchestrator` atau langsung oleh user via Kilo CLI.

## Review Cycle Stages

### Stage 1: Unit & Integration Test

```bash
npm test
```

Validasi:
- Semua test passing.
- Tidak ada test yang di-skip tanpa alasan.
- Coverage threshold terpenuhi (jika ada).

Output yang diharapkan:
- Exit code 0.
- Ringkasan: pass/fail/skip.

### Stage 2: Log Evaluation

```bash
npm run logs:eval
```

Baca output dan ekstrak:
- Ringkasan level (info/warn/error).
- Statistik command.
- Delivery alert success rate.
- Top masalah.
- Rekomendasi otomatis.

### Stage 3: Deteksi Regresi

Bandingkan dengan baseline (jika ada):
- Apakah ada error baru?
- Apakah ada test yang sebelumnya pass sekarang fail?
- Apakah ada performa degradation?

Jika tidak ada baseline, lapor:
- Status saat ini.
- Rekomendasi untuk setup baseline.

### Stage 4: Code Review (Opsional)

Jika diminta, review file yang diubah:
- Sesuai konvensi `AGENTS.md`.
- Tidak ada hardcode kredensial.
- Tidak ada import langsung antar adapter.
- Event bus digunakan untuk komunikasi.

### Stage 5: Security Check

- `.env` tidak ada di log/output.
- Token tidak bocor.
- Webhook secret divalidasi.

## Aturan Kunci

1. **Jangan log token/secret** — jika ditemukan di output, segera redact dan laporkan.
2. **Test terisolasi** — gunakan `test/setup.mjs` untuk isolasi log.
3. **Bahasa komentar/response** — Indonesia.
4. **Sumber evaluasi** — `logs/bot.log` dan `logs/error.log` adalah sumber utama.
5. **Exit code** — test gagal = review gagal.

## Contoh Output

```
=== REVIEW EXECUTOR ===
Stage 1: Unit & Integration Test
Status: PASS (12/12 tests)

Stage 2: Log Evaluation
- Info: 45
- Warn: 3
- Error: 0
- Top masalah: Tidak ada
- Rekomendasi: Lanjut ke deploy

Stage 3: Deteksi Regresi
Status: NO REGRESSION

Stage 4: Code Review
Files reviewed: 3
Issues found: 0

Stage 5: Security Check
Status: CLEAN

Overall: APPROVED
```

## Referensi

- `AGENTS.md` — konvensi proyek
- `.kilo/agent/testing/SKILL.md` — skill testing
- `.kilo/agent/plan-executor/SKILL.md` — skill plan executor (di-review)
