# Running Plan — Muna Development Trade Worktree

## Gambaran

Worktree memungkinkan kamu memiliki beberapa salinan kerja dari repo yang sama secara paralel. Setiap worktree bisa menjalankan instance bot Muna yang independen (port, log, session) tanpa saling mengganggu.

## Struktur Worktree

```
REPO_PATH/
  ├── src/
  ├── package.json
  ├── .env
  └── ...

WORKTREE_PATH/  (managed worktree oleh Agent Manager)
  ├── src/            → checkout cabang yang dipilih
  ├── package.json    → symlink/copy dari REPO_PATH
  ├── .env            → disalin dari REPO_PATH saat setup
  ├── node_modules/   → diinstal saat setup
  ├── logs/           → dibuat saat setup
  └── charts/         → dibuat saat setup
```

## Alur Kerja

### 1. Membuat Worktree

Agent Manager akan:
- Membuat worktree baru dari REPO_PATH ke path target (WORKTREE_PATH).
- Menjalankan `.kilo/setup-script.sh` secara otomatis:
  - `npm install` jika `node_modules` belum ada.
  - Menyalin `.env` dari REPO_PATH ke WORKTREE_PATH (tidak menimpa jika sudah ada).
  - Membuat direktori `logs` dan `charts`.

### 2. Menjalankan Bot di Worktree

Gunakan `.kilo/run-script.sh` dari dalam WORKTREE_PATH atau via Agent Manager session.

Agent Manager akan menyetel environment:
- `WORKTREE_PATH` — path worktree aktif.
- `REPO_PATH` — path repo utama.
- `MODE` — mode eksekusi (lihat di bawah).

## Mode Eksekusi

| MODE      | Perintah           | Deskripsi                                      |
|-----------|--------------------|-------------------------------------------------|
| `start`   | `npm start`        | Jalankan bot production (default).             |
| `dev`     | `npm run dev`      | Jalankan dengan hot-reload (`node --watch`).   |
| `test`    | `npm test`         | Jalankan test suite offline (`node:test`).      |

Contoh penggunaan:
```bash
MODE=dev .kilo/run-script.sh
```

## Menghindari Konflik Port

`.kilo/run-script.sh` menganalisis `WORKTREE_PATH` untuk menghasilkan offset port unik:
- Base port: `3000`
- Offset dihitung dari hash MD5/CKSUM dari path worktree (rentang 0–49).
- Port akhir: `3000 + offset` (rentang 3000–3049).

Ini artinya setiap worktree otomatis mendapat port yang berbeda tanpa konfigurasi manual.

Jika terjadi konflik port (jarang), restart worktree yang lain atau pilih path worktree yang berbeda.

## Troubleshooting

### Setup timeout
- `.kilo/setup-script.sh` mengandalkan `npm install`. Jika terblock, cek:
  - Koneksi internet.
  - Permission direktori WORKTREE_PATH.
  - Versi Node.js sesuai `package.json` engines.

### Run script tidak berjalan
- Pastikan script executable: `chmod +x .kilo/run-script.sh`
- Pastikan `WORKTREE_PATH` dan `REPO_PATH` sudah di-set.
- Cek apakah `node_modules` ada di worktree.

### Port conflict
- Cek proses yang menggunakan port: `lsof -i :<port>` atau `ss -tlnp | grep <port>`
- Matikan proses yang konflik atau buat worktree dengan path berbeda agar offset port berubah.

### Logs tidak muncul
- Direktori `logs/` dibuat otomatis oleh setup script.
- Pastikan permission direktori worktree memungkinkan penulisan file.

### .env hilang
- `.env` disalin dari REPO_PATH saat setup pertama. Jika REPO_PATH tidak punya `.env`, salin manual dari sumber yang aman.
- Jangan pernah commit `.env`.

## Integrasi npm scripts

Worktree tetap menggunakan `package.json` yang ada di repo utama:
- `npm start` → menjalankan `node src/index.js` (engine bot).
- `npm run dev` → menjalankan `node --watch src/index.js`.
- `npm test` → menjalankan test suite `node:test`.

Tidak ada modifikasi pada script npm yang ada; worktree hanya meminjam skrip tersebut dengan isolasi file system dan port.
