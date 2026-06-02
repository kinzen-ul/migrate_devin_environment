#!/usr/bin/env bash
# ============================================================
# status.sh — バックエンド & フロントエンドのプロセス確認
# 使い方: ./status.sh
# ============================================================

ROOT="$(cd "$(dirname "$0")" && pwd)"
PIDDIR="$ROOT/.pids"

check_process() {
  local name="$1" pidfile="$2" port="$3"

  echo "--- $name ---"

  if [[ ! -f "$pidfile" ]]; then
    echo "  状態  : 停止中 (PID ファイルなし)"
    echo "  ポート : $port"
    echo ""
    return
  fi

  local pid
  pid=$(cat "$pidfile")

  if kill -0 "$pid" 2>/dev/null; then
    # プロセス詳細
    local cmd elapsed
    cmd=$(ps -p "$pid" -o comm= 2>/dev/null || echo "不明")
    elapsed=$(ps -p "$pid" -o etime= 2>/dev/null | tr -d ' ' || echo "不明")

    echo "  状態  : 起動中"
    echo "  PID   : $pid"
    echo "  コマンド: $cmd"
    echo "  起動後 : $elapsed"
    echo "  URL   : http://localhost:$port"

    # ポートが実際に LISTEN しているか確認
    if command -v ss &>/dev/null; then
      if ss -tlnp 2>/dev/null | grep -q ":$port "; then
        echo "  ポート : :$port LISTEN 中"
      else
        echo "  ポート : :$port まだ待機中 (起動途中の可能性)"
      fi
    elif command -v lsof &>/dev/null; then
      if lsof -i ":$port" -sTCP:LISTEN &>/dev/null; then
        echo "  ポート : :$port LISTEN 中"
      else
        echo "  ポート : :$port まだ待機中 (起動途中の可能性)"
      fi
    fi
  else
    echo "  状態  : 停止中 (PID: $pid は存在しません)"
    rm -f "$pidfile"
  fi

  echo ""
}

echo "==============================="
echo " Devin 移行ツール プロセス状態"
echo "==============================="
echo ""

check_process "バックエンド  (NestJS)" "$PIDDIR/backend.pid"  "3001"
check_process "フロントエンド (Vite)"  "$PIDDIR/frontend.pid" "5173"

# ログファイルの末尾を表示 (あれば)
show_log_tail() {
  local name="$1" logfile="$2"
  if [[ -f "$logfile" ]]; then
    echo "--- $name 最新ログ (末尾5行) ---"
    tail -n 5 "$logfile" | sed 's/^/  /'
    echo ""
  fi
}

show_log_tail "バックエンド"   "$ROOT/logs/backend.log"
show_log_tail "フロントエンド" "$ROOT/logs/frontend.log"
