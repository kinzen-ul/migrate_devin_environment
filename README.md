---
title: "Devin環境間データ移行ツール"
description: "DevinのEnterprise APIを利用して、環境間でデータを移行するための管理ツール。セッション履歴、Knowledge、Playbooks、Skillsなどを移行可能"
tags:
  - devin
  - enterprise-api
  - data-migration
  - react
  - nestjs
  - sqlite
  - typescript
  - documentation
category: "documentation"
priority: "high"
status: "active"
related:
  - "./AGENTS.md"
  - "./issues/epic_001/epic_001.md"
  - "./issues/epic_001/issue_001.md"
  - "./issues/epic_001/issue_002.md"
  - "./issues/epic_001/issue_003.md"
  - "./issues/epic_001/issue_004.md"
  - "./issues/epic_001/issue_005.md"
  - "./issues/epic_001/issue_006.md"
created_at: "2026-06-01"
updated_at: "2026-06-01"
---

# Devin環境間データ移行ツール

DevinのEnterprise APIを利用して、環境間でデータを移行するための管理ツールです。

## 実行環境
- **ローカル実行前提**: 本アプリケーションはユーザーのローカル環境で実行されることを前提とする
- **APIキー管理**: APIキーは環境変数（.env）で管理する

## 機能

- 🔑 **APIキー管理**: ソース環境と宛先環境のEnterprise APIキーを環境変数で設定
- 📤 **データエクスポート**: セッション履歴、Knowledge、Playbooks、Skillsをエクスポート
- 👀 **データプレビュー**: エクスポートデータをプレビューし、インポートするデータを選択
- 🔍 **重複チェック**: 宛先環境との重複データを検出
- 📥 **データインポート**: 選択したデータを宛先環境にインポート

## 対象データ

- セッション履歴 (Sessions)
- Knowledgeノート (Knowledge)
- プレイブック (Playbooks)
- Skills (Skills)
- シークレット (Secrets) - オプション

## 技術スタック

- **フロントエンド**: React (Vite)
- **バックエンド**: NestJS
- **データベース**: SQLite (Prisma ORM)
- **API**: Devin Enterprise API v1/v3
- **UIライブラリ**: shadcn/ui (Radix UI + Tailwind CSS)
- **言語**: TypeScript

## 始め方

### 前提条件

- Node.js 18以上
- npmまたはyarn
- Devin Enterprise APIキー（ソース環境と宛先環境）

### インストール

```bash
# リポジトリのクローン
git clone <repository-url>
cd migrate_devin_environment

# バックエンドのセットアップ
cd backend
npm install
cp ../.env.example .env
# .envを編集してAPIキーなどを設定
npx prisma generate
npx prisma migrate dev

# フロントエンドのセットアップ
cd ../frontend
npm install
```

### 環境変数の設定

`.env`ファイル（backendディレクトリ）に以下の環境変数を設定してください：

```env
# データベース
DATABASE_URL="file:./dev.db"

# Devin API
DEVIN_API_BASE_URL="https://api.devin.ai"
DEVIN_SOURCE_API_KEY="cog_your_source_api_key"
DEVIN_DESTINATION_API_KEY="cog_your_destination_api_key"

# アプリケーション
PORT=3001
FRONTEND_URL="http://localhost:5173"

# ログ
LOG_LEVEL="debug"
```

### 開発サーバーの起動

```bash
# バックエンド（ターミナル1）
cd backend
npm run start:dev

# フロントエンド（ターミナル2）
cd frontend
npm run dev
```

ブラウザで `http://localhost:5173` にアクセスしてください。

## 使用方法

### 1. APIキーの設定

`.env`ファイルにソース環境と宛先環境のAPIキーを設定します。アプリケーション起動時に自動的に検証されます。

### 2. データのエクスポート

1. 「エクスポート」画面に移動
2. エクスポートするデータタイプを選択
   - セッション履歴
   - Knowledge
   - Playbooks
   - Skills
3. 「エクスポート」ボタンをクリック
4. エクスポートが完了するまで待機

### 3. データのプレビュー

1. 「プレビュー」画面に移動
2. エクスポートデータを確認
3. 検索・フィルタリングを使用してデータを絞り込み
4. インポートするデータを選択

### 4. 重複チェック

1. 「重複チェック」ボタンをクリック
2. 宛先環境との重複データを検出
3. 重複データのアクションを選択
   - スキップ
   - 上書き
   - 名前変更
   - 両方保持

### 5. データのインポート

1. 「インポート」画面に移動
2. インポートデータのサマリーを確認
3. 「インポート」ボタンをクリック
4. インポートが完了するまで待機
5. インポート結果を確認

## プロジェクト構造

```
migrate_devin_environment/
├── backend/                 # NestJSバックエンド
│   ├── src/
│   │   ├── modules/        # 機能モジュール
│   │   ├── common/         # 共通ユーティリティ
│   │   ├── config/         # 設定
│   │   └── main.ts
│   ├── prisma/             # Prisma設定
│   └── package.json
├── frontend/               # Reactフロントエンド
│   ├── src/
│   │   ├── components/     # Reactコンポーネント
│   │   ├── pages/          # ページ
│   │   ├── services/       # APIサービス
│   │   └── main.tsx
│   └── package.json
├── .env                    # 環境変数
├── .env.example            # 環境変数テンプレート
└── README.md
```

詳細な構造については[AGENTS.md](./AGENTS.md)を参照してください。

## 開発

### バックエンド

```bash
cd backend
npm run start:dev     # 開発サーバー
npm run build         # ビルド
npm run start:prod    # プロダクションサーバー
npm run test          # テスト
npm run lint          # Lint
```

### フロントエンド

```bash
cd frontend
npm run dev           # 開発サーバー
npm run build         # ビルド
npm run test          # テスト
npm run lint          # Lint
```

## セキュリティ

- APIキーは環境変数で管理し、データベースには保存しません
- .envファイルは.gitignoreに含め、リポジトリにコミットしません
- ローカル実行前提のため、ネットワーク通信はHTTPSを使用します
- 入力バリデーションが実装されています

## トラブルシューティング

### データベース接続エラー

```bash
cd backend
npx prisma generate
rm prisma/dev.db
npx prisma migrate dev
```

### API認証エラー

- APIキーが正しく設定されているか確認
- APIキーの有効期限を確認
- APIキーの権限を確認
- 環境変数が正しく読み込まれているか確認

詳細なトラブルシューティングについては[AGENTS.md](./AGENTS.md)を参照してください。

## ドキュメント

- [Devin Enterprise APIドキュメント](https://docs.devin.ai/ja/api-reference/getting-started/enterprise-quickstart)
- [AGENTS.md](./AGENTS.md) - 開発者ガイド
- [Epic 001](./issues/epic_001/epic_001.md) - 開発計画

## プロジェクト管理

- **Epic**: [epic_001.md](./issues/epic_001/epic_001.md) - Devin環境間データ移行ツールの開発
- **Issues**:
  - [issue_001.md](./issues/epic_001/issue_001.md) - プロジェクトセットアップと初期構築
  - [issue_002.md](./issues/epic_001/issue_002.md) - APIキー環境変数管理と検証機能の実装
  - [issue_003.md](./issues/epic_001/issue_003.md) - データエクスポート機能の実装
  - [issue_004.md](./issues/epic_001/issue_004.md) - データプレビュー機能の実装
  - [issue_005.md](./issues/epic_001/issue_005.md) - 重複チェック機能の実装
  - [issue_006.md](./issues/epic_001/issue_006.md) - データインポート機能の実装

## ライセンス

MIT License

## 貢献

プルリクエストをお待ちしています。大きな変更を提案する場合は、まずissueを開いて議論してください。

## サポート

問題や質問がある場合は、issueを開いてください。