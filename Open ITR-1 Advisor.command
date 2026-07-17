#!/bin/zsh
set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$APP_DIR"

if ! command -v npm >/dev/null 2>&1; then
  echo "npm was not found. Install Node.js first, then run this launcher again."
  read -r "unused?Press Return to close this window."
  exit 1
fi

open "http://127.0.0.1:1420"
npm run dev -- --host 127.0.0.1
