#!/usr/bin/env bash
set -euo pipefail

WORKTREE_PATH="${WORKTREE_PATH:-$(pwd)}"
REPO_PATH="${REPO_PATH:-}"
MODE="${MODE:-start}"

echo "=== Muna Worktree Run ==="
echo "WORKTREE_PATH=${WORKTREE_PATH}"
echo "REPO_PATH=${REPO_PATH}"
echo "MODE=${MODE}"

cleanup() {
  echo ""
  echo "Menerima sinyal shutdown, menghentikan bot..."
  exit 0
}
trap cleanup SIGINT SIGTERM

cd "${WORKTREE_PATH}"

HASH=$(echo -n "${WORKTREE_PATH}" | md5sum 2>/dev/null | cut -d' ' -f1 || echo -n "${WORKTREE_PATH}" | cksum 2>/dev/null | cut -d' ' -f1 || echo "0")
OFFSET=$((16#${HASH:0:4} % 50))
PORT=$((3000 + OFFSET))
export PORT="${PORT}"
echo "Port dialokasikan: ${PORT}"

START_CMD=""
case "${MODE}" in
  dev)
    START_CMD="npm run dev"
    ;;
  test)
    START_CMD="npm test"
    ;;
  start|*)
    START_CMD="npm start"
    ;;
esac

echo "Menjalankan: ${START_CMD}"
echo "---"

"${START_CMD}"
EXIT_CODE=$?

echo "---"
echo "Proses bot dihentikan dengan exit code ${EXIT_CODE}"
exit "${EXIT_CODE}"
