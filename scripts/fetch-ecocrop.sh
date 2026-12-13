#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$ROOT/data/ecocrop/EcoCrop_DB.csv"
URL="https://raw.githubusercontent.com/OpenCLIM/ecocrop/f13577f4237604b15d85d8e43741714a2d1eb2d4/EcoCrop_DB.csv"
EXPECTED="4187e8846336e185c4583165211c5981855e95adfbefd897bd2bd481de48d106"

mkdir -p "$(dirname "$DEST")"
curl -fsSL "$URL" -o "$DEST"

if command -v shasum >/dev/null 2>&1; then
  ACTUAL="$(shasum -a 256 "$DEST" | awk '{print $1}')"
else
  ACTUAL="$(sha256sum "$DEST" | awk '{print $1}')"
fi

if [ "$ACTUAL" != "$EXPECTED" ]; then
  echo "ECOCROP checksum mismatch: $ACTUAL" >&2
  exit 1
fi

echo "ECOCROP ready: $DEST"
