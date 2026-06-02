#!/usr/bin/env bash
# ============================================================
# stop.sh — バックエンド & フロントエンドを停止
# 使い方: ./stop.sh
# ============================================================
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PIDDIR="$ROOT/.pids"

stop_process() {
  local name="$1" pidfile="$2"

  if [[ ! -f "$pidfile" ]]; then
    echo "[INFO] $name の PID ファイルが見つかりません (既に停止済みの可能性があります)"
    return
  fi

  local pid
  pid=$(cat "$pidfile")

  if kill -0 "$pid" 2>/dev/null; then
    echo "[INFO] $name を停止します (PID: $pid)..."
    kill "$pid"
    # 最大5秒待ってから強制終了
    for i in $(seq 1 10); do
      sleep 0.5
      if ! kill -0 "$pid" 2>/dev/null; then
        echo "[INFO] $name が停止しました"
        rm -f "$pidfile"
        return
      fi
    done
    echo "[WARN] $name が応答しないため強制終了します (SIGKILL)"
    kill -9 "$pid" 2>/dev/null || true
    rm -f "$pidfile"
  else
    echo "[INFO] $name は既に停止しています (PID: $pid)"
    rm -f "$pidfile"
  fi
}

stop_process "バックエンド"   "$PIDDIR/backend.pid"
stop_process "フロントエンド" "$PIDDIR/frontend.pid"

echo ""
echo "=== 停止完了 ==="
