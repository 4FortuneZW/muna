#!/usr/bin/env bash
set -euo pipefail

echo "=== Muna Worktree Setup ==="

if [[ -z "${WORKTREE_PATH:-}" ]]; then
  echo "ERROR: WORKTREE_PATH environment variable is not set."
  exit 1
fi

if [[ -z "${REPO_PATH:-}" ]]; then
  echo "ERROR: REPO_PATH environment variable is not set."
  exit 1
fi

echo "WORKTREE_PATH=${WORKTREE_PATH}"
echo "REPO_PATH=${REPO_PATH}"

echo "[1/4] Checking npm dependencies..."
if [[ ! -d "${WORKTREE_PATH}/node_modules" ]]; then
  echo "  node_modules tidak ditemukan, menjalankan npm install..."
  (cd "${WORKTREE_PATH}" && npm install)
  echo "  npm install selesai."
else
  echo "  node_modules sudah ada, skip npm install."
fi

echo "[2/4] Checking .env configuration..."
if [[ -f "${REPO_PATH}/.env" ]]; then
  if [[ ! -f "${WORKTREE_PATH}/.env" ]]; then
    echo "  Menyalin .env dari REPO_PATH ke WORKTREE_PATH..."
    cp "${REPO_PATH}/.env" "${WORKTREE_PATH}/.env"
    echo "  .env berhasil disalin."
  else
    echo "  .env sudah ada di worktree, tidak menimpa."
  fi
else
  echo "  Peringatan: .env tidak ditemukan di REPO_PATH. Pastikan konfigurasi kredensial tersedia."
fi

echo "[3/4] Ensuring logs directory..."
if [[ ! -d "${WORKTREE_PATH}/logs" ]]; then
  mkdir -p "${WORKTREE_PATH}/logs"
  echo "  Direktori logs dibuat."
else
  echo "  Direktori logs sudah ada."
fi

echo "[4/4] Ensuring charts directory..."
if [[ ! -d "${WORKTREE_PATH}/charts" ]]; then
  mkdir -p "${WORKTREE_PATH}/charts"
  echo "  Direktori charts dibuat."
else
  echo "  Direktori charts sudah ada."
fi

echo "=== Setup selesai ==="
exit 0
