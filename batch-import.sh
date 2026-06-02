#!/bin/bash
#
# Devin CSV Batch Import - シェルラッパー
#
# Usage:
#   ./batch-import.sh --type knowledge --scope org --org-id <id> --file <path>
#   ./batch-import.sh                          # 対話モード
#   ./batch-import.sh --help                   # ヘルプ表示
#

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BATCH_DIR="$SCRIPT_DIR/src/batch"

# node_modules が未インストールの場合はインストール
if [ ! -d "$BATCH_DIR/node_modules" ]; then
  echo "📦 依存パッケージをインストール中..."
  cd "$BATCH_DIR"
  npm install --silent
  cd "$SCRIPT_DIR"
fi

# ts-node で実行
cd "$BATCH_DIR"
exec npx ts-node batch-import.ts "$@"
