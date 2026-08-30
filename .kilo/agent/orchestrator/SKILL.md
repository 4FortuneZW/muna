---
name: orchestrator
description: Agent orchestration untuk Muna Development Trade. Trigger plan-executor atau review-executor berdasarkan kondisi, kelola alur kerja implementasi + review, dan eskalsi masalah yang tidak bisa diselesaikan oleh agent lain. Gunakan untuk automasi development cycle.
version: 1.0.0
---

# Orchestrator — Muna Development Trade

Skill untuk mengorkestrasi alur kerja development: pilih agent (plan-executor atau review-executor), jalankan, dan kelola hasilnya.

## Invokasi

Agent ini adalah entry point untuk automation. Bisa dipanggil:
- Langsung oleh user via Kilo CLI.
- Secara otomatis setelah implementasi (trigger review).
- Berdasarkan kondisi tertentu (misal: setelah N task selesai).

## Arsitektur Orchestrator

```
┌─────────────────┐
│   Orchestrator  │
│                 │
│  ┌───────────┐  │
│  │  Decision │  │
│  │  Engine   │  │
│  └─────┬─────┘  │
│        │        │
│   ┌────┴────┐   │
│   │         │   │
│   ▼         ▼   │
┌────────┐ ┌────────┐
│Plan    │ │Review  │
│Executor│ │Executor│
└────────┘ └────────┘
```

## Decision Matrix

| Kondisi | Action | Agent |
|----------|--------|-------|
| `plan.md` ada dan task belum selesai | Jalankan implementasi fase berikutnya | `plan-executor` |
| Kode baru diubah/ditambahkan | Jalankan review cycle | `review-executor` |
| Test gagal setelah implementasi | Eskalsi ke user | — |
| Error tidak terduga | Eskalsi ke user | — |
| Semua task selesai dan test passing | Lapor ke user | — |
| User minta review eksplisit | Jalankan review | `review-executor` |

## Workflow Standard

### Implementasi + Review Loop

```
1. Orchestrator terpanggil
2. Cek plan.md: ada task pending?
   ├── YA → Trigger plan-executor
   │         ├── Execute fase/task
   │         ├── Run npm test
   │         └── Jika pass → Trigger review-executor
   │                    ├── Run test suite
   │                    ├── Eval logs
   │                    └── Report to user
   └── TIDAK → Trigger review-executor (standalone)
               ├── Run test suite
               ├── Eval logs
               └── Report to user
```

### Contoh: Trigger Implementasi

```bash
# Orchestrator membaca plan.md, menemukan Phase 1 incomplete
# Memanggil plan-executor untuk eksekusi
```

### Contoh: Trigger Review

```bash
# User minta review
# Orchestrator memanggil review-executor
```

## Aturan Kunci

1. **Jangan override plan.md** — sumber kebenaran adalah `plan.md`.
2. **Jangan skip review** — setiap implementasi WAJIB diikuti review.
3. **Eskalsi jika gagal** — jika agent gagal >3x, eskalsi ke user.
4. **Bahasa komentar/response** — Indonesia.
5. **Log semua keputusan** — catat alasan memilih agent tertentu.
6. **Konvensi proyek** — hormati `AGENTS.md`.

## Contoh Output

```
=== ORCHESTRATOR ===
Decision: Implementasi + Review
Agent terpilih: plan-executor → review-executor

[plan-executor]
Fase: Phase 1 - Foundation
Task: 1.1 Project structure + TypeScript setup
Status: COMPLETED
Files: 3 modified
Test: PASS (5/5)

[review-executor]
Stage 1: Unit & Integration Test
Status: PASS (12/12)
Stage 2: Log Evaluation
Status: CLEAN
Stage 3: Deteksi Regresi
Status: NO REGRESSION
Overall: APPROVED

Next: Phase 1 - Task 1.2 (SQLite database)
```

## Referensi

- `AGENTS.md` — konvensi proyek
- `plan.md` — roadmap MVP
- `.kilo/agent/plan-executor/SKILL.md` — agent eksekusi plan
- `.kilo/agent/review-executor/SKILL.md` — agent review cycle
