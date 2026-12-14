#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"

PYTHON="${PYTHON:-$ROOT/.venv/bin/python}"
PORT="${PORT:-8000}"
HOST="${HOST:-127.0.0.1}"

if [ ! -x "$PYTHON" ]; then
  echo "Python venv tidak ditemukan: $PYTHON" >&2
  echo "Buat venv dulu, misalnya: python3.12 -m venv $ROOT/.venv" >&2
  echo "lalu: $ROOT/.venv/bin/pip install -r $HERE/requirements.txt" >&2
  exit 1
fi

cd "$HERE"
exec "$PYTHON" -m uvicorn app.main:app \
  --host "$HOST" \
  --port "$PORT" \
  "$@"
