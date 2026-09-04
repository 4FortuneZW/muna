---
name: gitops
description: Agent operasi Git untuk Muna Development Trade. Handle staging, commit, push, pull, PR, dan review code changes. Gunakan untuk workflow pengembangan sehari-hari yang melibatkan Git dan GitHub.
version: 1.0.0
---

# GitOps — Muna Development Trade

Skill untuk menangani alur kerja Git: review perubahan, staging, commit, push, pull, buat PR, dan verifikasi dasar sebelum merge.

## Invokasi

Agent ini di-trigger langsung oleh user atau sebagai ganti orchestrator untuk tugas-tugas Git/GitHub sehari-hari.

## Source of Truth

- `AGENTS.md` — konvensi proyek
- `plan.md` — roadmap/source of truth fitur
- `.kilo/agent/testing/SKILL.md` — test suite
- Branch workflow: `main` (stabil), `bot-running` (aktif), worktree terpisah untuk fitur

## Daftar Operasi

### 1. Review Perubahan

```bash
git status
git diff
git diff --stat
```

Validasi:
- Tidak ada file rahasia yang ikut berubah (`dotenv`, token, `.env`).
- Perubahan sesuai konvensi `AGENTS.md`.
- Tidak ada import langsung antar adapter.

### 2. Staging

```bash
git add <path>
```

Aturan:
- Stage hanya file yang relevan.
- Jangan stage file generated yang tidak perlu di-commit kecuali diminta.
- Gunakan `git add -p` untuk staging selektif jika diperlukan.

### 3. Commit

Buat commit message yang jelas dan terstruktur:

```
<type>(<scope>): <subject>

<body>

<footer>
```

Type yang diterima:
- `feat`: fitur baru
- `fix`: bug fix
- `refactor`: perubahan kode tanpa perubahan fitur
- `docs`: perubahan dokumentasi
- `test`: tambahan/perbaikan test
- `chore`: maintenance, dependency, tooling

Contoh:
```
feat(db): add SQLite repositories + daily levels calculator

- Add better-sqlite3 schema for alerts, signals, fibo, sr zones
- Add repository layer with unit tests
- Add DailyLevelsCalculator with Binance integration
- Update config to support databasePath
```

Aturan:
- Jangan commit token/kredensial.
- Jangan force-push ke branch utama tanpa persetujuan.
- Jika ada breaking change, sebutkan di body/footer.

### 4. Pull / Fetch

```bash
git pull --rebase origin <branch>
```

Validasi:
- Pastikan working tree clean sebelum merge.
- Jika conflict, laporkan dan minta arahan sebelum resolve paksa.
- Setelah pull, jalankan `npm test`.

### 5. Push

```bash
git push origin <branch>
```

Validasi:
- Branch tracking sudah benar.
- Tidak ada push ke `main` tanpa review/PR kecuali diminta eksplisit.
- Jika push ditolak karena non-fast-forward, lakukan pull/rebase terlebih dahulu.

### 6. Pull Request / Review

Jika GitHub CLI tersedia:

```bash
gh pr create --title "<title>" --body "<body>"
gh pr view
gh pr checks
```

Aturan PR:
- Base branch biasanya `main`.
- Title mengikuti format commit message.
- Body menjelaskan motivasi, perubahan utama, dan test yang dijalankan.
- Review minimal: pastikan `npm test` passing, tidak ada token bocor, tidak ada import antar adapter.

### 7. Verifikasi Sebelum Merge

- `npm test` passing.
- Tidak ada error baru di log evaluasi.
- Perubahan sesuai `plan.md` atau kebutuhan yang disepakati.
- File yang diubah tidak menambah dependency berbahaya tanpa diskusi.

### 8. Operasi Gabungan

Contoh alur kerja standar:

1. `git status`
2. `git diff --stat`
3. `git add <files>`
4. `git commit -m "..."` atau `git commit` untuk message interaktif
5. `git pull --rebase origin <branch>`
6. `npm test`
7. `git push origin <branch>`
8. `gh pr create ...` (jika perlu)
9. Laporkan hasil: commit hash, test status, PR URL, catatan penting.

## Aturan Kunci

1. **Jangan hardcode kredensial** — semua lewat `.env`.
2. **Jangan commit token/secret** — jika terdeteksi, segera hentikan dan laporkan.
3. **Jangan force-push branch bersamaan** tanpa arahan eksplisit.
4. **Test wajib** — sebelum push/PR, jalankan `npm test`.
5. **Bahasa komentar/response** — Indonesia.
6. **Konvensi proyek** — hormati `AGENTS.md`.
7. **Source of truth** — `plan.md` adalah acuan fitur, bukan asumsi.

## Contoh Output

```
=== GITOPS ===
Aksi: Commit + Push + PR

Git status:
 M src/adapters/webhook.js
 M src/analysis/daily-levels.js
 ?? test/daily-levels.test.js

Commit message:
feat(core): add webhook server + daily levels calculator

Test result: PASS (57/57)
PR: https://github.com/4FortuneZW/muna/pull/1
```

## Referensi

- `AGENTS.md` — konvensi proyek
- `plan.md` — roadmap MVP
- `.kilo/agent/testing/SKILL.md` — skill testing
