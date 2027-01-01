#!/usr/bin/env bash
# Board-compatible service script for MACC (web :12005, api :8010)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
API_DIR="$ROOT/apps/api"
WEB_DIR="$ROOT/apps/web"
PID_FILE="$ROOT/.service.pid"
API_PID_FILE="$ROOT/.api.pid"
WEB_PID_FILE="$ROOT/.web.pid"
LOG_FILE="$ROOT/service.log"

mkdir -p "$ROOT/workspaces"

api_imports_ok() {
  [[ -x "$API_DIR/.venv/bin/python" ]] && \
    (cd "$API_DIR" && "$API_DIR/.venv/bin/python" -c "import mac_protocol, app") >/dev/null 2>&1
}

ensure_api_env() {
  if [[ ! -x "$API_DIR/.venv/bin/uvicorn" ]]; then
    echo "[macc] creating API venv…"
    python3 -m venv "$API_DIR/.venv"
    "$API_DIR/.venv/bin/pip" install -q --upgrade pip
  fi
  if ! api_imports_ok; then
    echo "[macc] installing/repairing API deps…"
    "$API_DIR/.venv/bin/pip" install -q fastapi 'uvicorn[standard]' 'sqlalchemy[asyncio]' aiosqlite \
      pydantic pydantic-settings python-dotenv pyyaml sse-starlette httpx
    "$API_DIR/.venv/bin/pip" install -q -e "$ROOT/packages/mac-protocol"
    "$API_DIR/.venv/bin/pip" install -q -e "$API_DIR"
  fi
  if ! api_imports_ok; then
    echo "[macc] API deps still unavailable after install" >&2
    exit 1
  fi
}

start_api() {
  cd "$API_DIR"
  nohup "$API_DIR/.venv/bin/uvicorn" app.main:app --host 0.0.0.0 --port 8010 \
    >>"$LOG_FILE" 2>&1 &
  echo $! >"$API_PID_FILE"
}

start_web() {
  if [[ ! -d "$WEB_DIR/node_modules" ]]; then
    echo "[macc] installing web deps…"
    (cd "$WEB_DIR" && npm install)
  fi
  cd "$WEB_DIR"
  nohup npx vite --host 0.0.0.0 --port 12005 >>"$LOG_FILE" 2>&1 &
  echo $! >"$WEB_PID_FILE"
}

is_listening() {
  local port="$1"
  ss -ltn "sport = :$port" 2>/dev/null | grep -q ":$port" || \
    (command -v lsof >/dev/null && lsof -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1)
}

cmd_start() {
  # Board start/stop always lands here. Repair a moved/broken venv before boot.
  ensure_api_env
  if is_listening 8010; then
    echo "[macc] API already on :8010"
  else
    start_api
    echo "[macc] API started (pid $(cat "$API_PID_FILE"))"
  fi
  if is_listening 12005; then
    echo "[macc] Web already on :12005"
  else
    start_web
    echo "[macc] Web started (pid $(cat "$WEB_PID_FILE"))"
  fi
  echo "$$" >"$PID_FILE"
  # wait until API and web respond (board health check uses web :12005)
  for _ in $(seq 1 60); do
    if curl -sf "http://127.0.0.1:8010/api/v1/health" >/dev/null 2>&1 \
      && curl -sf "http://127.0.0.1:12005/" >/dev/null 2>&1; then
      exit 0
    fi
    sleep 0.5
  done
  if ! curl -sf "http://127.0.0.1:8010/api/v1/health" >/dev/null 2>&1; then
    echo "[macc] api not ready" >&2
    tail -n 40 "$LOG_FILE" >&2 || true
    exit 1
  fi
  echo "[macc] web not ready" >&2
  exit 1
}

cmd_stop() {
  for f in "$WEB_PID_FILE" "$API_PID_FILE" "$PID_FILE"; do
    if [[ -f "$f" ]]; then
      kill "$(cat "$f")" 2>/dev/null || true
      rm -f "$f"
    fi
  done
  # best-effort free ports
  if command -v fuser >/dev/null; then
    fuser -k 12005/tcp 2>/dev/null || true
    fuser -k 8010/tcp 2>/dev/null || true
  fi
  echo "[macc] stopped"
}

cmd_status() {
  # Board 约定：exit 0 = running，非 0 = stopped（见 board/app/services.py）
  local api_up=0 web_up=0
  if is_listening 8010; then api_up=1; fi
  if is_listening 12005; then web_up=1; fi
  echo -n "api:8010 "; [[ $api_up -eq 1 ]] && echo up || echo down
  echo -n "web:12005 "; [[ $web_up -eq 1 ]] && echo up || echo down
  # Board 探活只打 web:12005。API 挂了也必须报 stopped，否则面板会显示 running，Start 被禁用。
  if [[ $api_up -eq 1 && $web_up -eq 1 ]]; then
    return 0
  fi
  echo "MACC: stopped"
  return 1
}

case "${1:-start}" in
  start) cmd_start ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  restart) cmd_stop; sleep 1; cmd_start ;;
  *) echo "usage: $0 {start|stop|status|restart}"; exit 1 ;;
esac
