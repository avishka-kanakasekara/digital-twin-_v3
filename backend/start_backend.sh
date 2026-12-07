#!/bin/zsh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$ROOT/backend"

# Drop Cursor/agent loopback proxies
unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy
export NO_PROXY='*'

cd "$BACKEND"
echo "Starting backend on http://127.0.0.1:8000 ..."
exec "$BACKEND/venv/bin/python" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir "$BACKEND/app"
