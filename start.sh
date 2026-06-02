#!/usr/bin/env bash
# ============================================================
# start.sh — バックエンド & フロントエンドを起動
# 使い方: ./start.sh [--prod]
#   --prod  本番ビルド起動 (デフォルト: 開発モード)
# ============================================================
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PIDDIR="$ROOT/.pids"
mkdir -p "$PIDDIR"

PROD=false
[[ "${1:-}" == "--prod" ]] && PROD=true

# ---- 既に起動済みなら警告 ----
BE_PID_FILE="$PIDDIR/backend.pid"
FE_PID_FILE="$PIDDIR/frontend.pid"

warn_if_running() {
  local name="$1" pidfile="$2"
  if [[ -f "$pidfile" ]]; then
    local pid
    pid=$(cat "$pidfile")
    if kill -0 "$pid" 2>/dev/null; then
      echo "[WARN] $name は既に起動中です (PID: $pid) — 先に ./stop.sh を実行してください"
      return 1
    fi
  fi
  return 0
}

warn_if_running "バックエンド"  "$BE_PID_FILE"  || exit 1
warn_if_running "フロントエンド" "$FE_PID_FILE" || exit 1

# ---- バックエンド起動 ----
echo "[INFO] バックエンドを起動します..."
cd "$ROOT/src/backend"

if [[ "$PROD" == true ]]; then
  npm run build
  nohup npm run start:prod > "$ROOT/logs/backend.log" 2>&1 &
else
  nohup npm run start:dev > "$ROOT/logs/backend.log" 2>&1 &
fi

BE_PID=$!
echo "$BE_PID" > "$BE_PID_FILE"
echo "[INFO] バックエンド起動 (PID: $BE_PID, ログ: logs/backend.log)"

# ---- フロントエンド起動 ----
echo "[INFO] フロントエンドを起動します..."
cd "$ROOT/src/frontend"

mkdir -p "$ROOT/logs"

if [[ "$PROD" == true ]]; then
  npm run build
  nohup npm run preview > "$ROOT/logs/frontend.log" 2>&1 &
else
  nohup npm run dev > "$ROOT/logs/frontend.log" 2>&1 &
fi

FE_PID=$!
echo "$FE_PID" > "$FE_PID_FILE"
echo "[INFO] フロントエンド起動 (PID: $FE_PID, ログ: logs/frontend.log)"

echo ""
echo "=== 起動完了 ==="
echo "  バックエンド : http://localhost:3001"
echo "  フロントエンド: http://localhost:5173"
echo ""
echo "  停止 : ./stop.sh"
echo "  確認 : ./status.sh"
