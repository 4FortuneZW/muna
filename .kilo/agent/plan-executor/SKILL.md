---
name: plan-executor
description: Agent eksekusi plan untuk Muna Development Trade. Baca plan.md, eksekusi fase dan task berurutan, jalankan test setelah setiap fase, dan laporkan progres. Gunakan saat implementasi fitur baru atau eksekusi roadmap MVP.
version: 1.0.0
---

# Plan Executor — Muna Development Trade

Skill untuk mengeksekusi `plan.md` secara sistematis: baca fase, eksekusi task, verifikasi dengan test, dan lanjut ke fase berikutnya.

## Invokasi

Agent ini di-trigger oleh `orchestrator` atau langsung oleh user via Kilo CLI.

## Source of Truth

- `plan.md` — satu source of truth untuk prioritas, task, dan kriteria sukses.
- `AGENTS.md` — konvensi proyek.
- `test/` — verifikasi hasil.
- `npm run logs:eval` — evaluasi log produksi.

## Workflow Eksekusi

### 1. Boot & Load Plan

```bash
cat plan.md
```

Validasi:
- `plan.md` ada dan dapat dibaca.
- Fase dan task terdefinisi dengan jelas.
- Tidak ada konflik antar task.

### 2. Pilih Fase Aktif

Pilih fase dengan prioritas tertinggi yang belum selesai.

Urutan eksekusi default:
1. **Phase 1: Foundation** (Week 1)
2. **Phase 2: Core Data** (Week 2)
3. **Phase 3: Analysis** (Week 3)
4. **Phase 4: Signals** (Week 4)
5. **Phase 5: Testing** (Week 5)
6. **Phase 6: Deployment** (Week 6)

Atau eksekusi task spesifik jika diminta.

### 3. Eksekusi Task

Untuk setiap task dalam fase:

1. **Implementasi** — tulis/modifikasi kode sesuai konvensi di `AGENTS.md`.
2. **Verifikasi syntax** — jalankan `node --check src/<file>.js` atau `npm run lint` jika tersedia.
3. **Jalankan test** — `npm test`.
4. **Evaluasi log** — jika ada error, jalankan `npm run logs:eval` untuk diagnosis.
5. **Commit** — hanya jika diminta user.

### 4. Kriteria Stop

- Semua task di fase aktif selesai.
- Test passing (exit 0).
- Tidak ada error baru di log.

Jika gagal >3x pada task yang sama, laporkan ke `orchestrator` untuk eskalsi.

### 5. Pelaporan

Setelah setiap fase selesai, laporkan:
- Task yang selesai.
- Test result (pass/fail).
- File yang diubah.
- Sisa task di fase berikutnya.

## Aturan Kunci

1. **Jangan skip test** — setiap perubahan kode WAJIB diikuti `npm test`.
2. **Jangan hardcode kredensial** — semua lewat `.env`.
3. **Isolasi adapter** — jangan impor adapter lain secara langsung.
4. **Bahasa komentar/response** — Indonesia.
5. **Source of truth** — `plan.md` adalah acuan, bukan asumsi.
6. **Test terisolasi** — gunakan `test/setup.mjs` untuk isolasi log.

## Contoh Output

```
=== PLAN EXECUTOR ===
Fase aktif: Phase 1 - Foundation
Task: 1.1 Project structure + TypeScript setup
Status: COMPLETED
Files: src/core/engine.js, src/core/config.js
Test: PASS (5/5)
Next: 1.2 SQLite database + repositories
```

## Referensi

- `AGENTS.md` — konvensi proyek
- `plan.md` — roadmap MVP
- `.kilo/agent/testing/SKILL.md` — skill testing
- `.kilo/agent/review-executor/SKILL.md` — skill review (dipanggil setelah implementasi)
