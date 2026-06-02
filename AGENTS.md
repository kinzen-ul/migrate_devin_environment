---
title: "Devin環境間データ移行ツール - エージェントガイド"
description: "開発者向けガイド。技術スタック、プロジェクト構造、開発ワークフロー、コーディング規約などを記載"
tags:
  - devin
  - developer-guide
  - documentation
  - nestjs
  - react
  - vite
  - typescript
  - prisma
  - sqlite
category: "documentation"
priority: "high"
status: "active"
related:
  - "./README.md"
  - "./issues/epic_001/epic_001.md"
  - "./issues/epic_002/epic_002.md"
created_at: "2026-06-01"
updated_at: "2026-06-03"
---

# Devin環境間データ移行ツール - エージェントガイド

## プロジェクト概要
DevinのEnterprise APIを利用し、環境Aから環境Bへ Knowledge、Playbooks、Sessions などのデータを移行する管理ツール。
ローカル実行前提で、APIキーは `.env` で管理します。

---

## 技術スタック

| 層 | 技術 |
|----|------|
| フロントエンド | React 19 + Vite 8 + TypeScript + Tailwind CSS 3 + React Router 7 |
| バックエンド | NestJS 11 + TypeScript + Prisma 5 (SQLite) |
| テスト (BE) | Jest + Supertest |
| テスト (FE) | Vitest + Testing Library |
| API連携 | Devin Enterprise API v1 / v3 (axios) |

---

## プロジェクト構造

```
migrate_devin_environment/
├── src/
│   ├── backend/                   # NestJS バックエンド (port 3001)
│   │   ├── src/
│   │   │   ├── config/
│   │   │   │   └── configuration.ts
│   │   │   ├── prisma/
│   │   │   │   ├── prisma.module.ts
│   │   │   │   └── prisma.service.ts
│   │   │   ├── common/filters/
│   │   │   │   └── http-exception.filter.ts
│   │   │   ├── modules/
│   │   │   │   ├── devin-api/     # Devin API クライアント
│   │   │   │   ├── export/        # エクスポートジョブ管理
│   │   │   │   ├── preview/       # エクスポートデータ閲覧
│   │   │   │   ├── duplicate-check/ # 重複チェック
│   │   │   │   ├── import/        # インポート実行
│   │   │   │   └── csv-import/    # CSVファイル取込
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── migrations/
│   │   ├── test/
│   │   │   └── app.e2e-spec.ts
│   │   └── .env                   # gitignore 対象
│   └── frontend/                  # React フロントエンド (port 5173)
│       ├── src/
│       │   ├── components/
│       │   │   ├── layout/Layout.tsx
│       │   │   └── ui/            # Badge, ProgressBar
│       │   ├── pages/
│       │   │   ├── HomePage.tsx
│       │   │   ├── ExportPage.tsx
│       │   │   ├── ExportListPage.tsx
│       │   │   ├── PreviewPage.tsx
│       │   │   └── CsvImportPage.tsx
│       │   ├── services/api.ts
│       │   ├── types/index.ts
│       │   ├── test/              # Vitest テスト
│       │   ├── App.tsx
│       │   └── main.tsx
│       ├── vitest.config.ts
│       └── .env
├── .env.example                   # テンプレート (git管理対象)
├── .gitignore
├── AGENTS.md                      # このファイル
├── README.md
└── issues/
    ├── epic_001/
    │   ├── epic_001.md
    │   └── issue_001.md ~ issue_006.md
    └── epic_002/
        ├── epic_002.md
        └── issue_001.md ~ issue_004.md
```

---

## 開発セットアップ

### バックエンド
```bash
cd src/backend
cp ../../.env.example .env
# .env を編集して DEVIN_SOURCE_API_KEY, DEVIN_DESTINATION_API_KEY を設定
npm install
npx prisma migrate dev
npm run start:dev   # http://localhost:3001
```

### フロントエンド
```bash
cd src/frontend
npm install
npm run dev         # http://localhost:5173
```

---

## テスト実行

```bash
# バックエンド 単体テスト
cd src/backend && npm test

# バックエンド E2Eテスト
cd src/backend
DATABASE_URL="file:./prisma/test.db" npx prisma migrate deploy
npm run test:e2e

# フロントエンド テスト
cd src/frontend && npm test
```

### テスト件数実績
| スイート | 件数 |
|---------|------|
| バックエンド 単体テスト | 27件 |
| バックエンド E2Eテスト | 16件 |
| フロントエンド テスト | 27件 |
| **合計** | **70件** |

---

## 環境変数 (`src/backend/.env`)

```env
DATABASE_URL="file:./prisma/dev.db"
DEVIN_API_BASE_URL="https://api.devin.ai"
DEVIN_SOURCE_API_KEY="apk_your_source_key"       # 移行元 (apk_user_* / apk_* / cog_* 形式)
DEVIN_DESTINATION_API_KEY="apk_your_dest_key"    # 移行先 (apk_user_* / apk_* / cog_* 形式)
PORT=3001
FRONTEND_URL="http://localhost:5173"
NODE_ENV="development"
```

- `.env` は `.gitignore` 対象 — コミットしないこと
- テンプレートは `.env.example` を使用

### APIキー種別と対応 API

| キー形式 | 種別 | 対応 API | sub-org 選択 |
|---------|------|---------|------------|
| `apk_*` / `apk_user_*` | v1 Legacy Key | Devin API v1 | 不可 (キーが org を決定) |
| `cog_*` | v3 Service User Token | Devin API v3 | 可能 (org 一覧から選択) |

v3 Service User Token を使用すると、エクスポート/インポート時に組織 (sub-org) を選択できます。

---

## APIエンドポイント一覧

| メソッド | パス | 説明 |
|--------|------|------|
| GET | `/api/devin/validate?target=source\|destination&apiKey=` | APIキー検証 (レスポンスに `keyType: 'v1'\|'v3'` 含む) |
| GET | `/api/devin/organizations?apiKey=cog_...` | Organization 一覧取得 (v3 cog_* キー専用) |
| GET | `/api/exports` | エクスポート一覧 |
| POST | `/api/exports` | エクスポート開始 `{types, sourceApiKey?, sourceOrgId?}` |
| GET | `/api/exports/:id/status` | 進捗確認 |
| DELETE | `/api/exports/:id` | 削除 |
| GET | `/api/exports/:id/preview/summary` | サマリー (件数) |
| GET | `/api/exports/:id/preview/data` | データ一覧 (ページング) |
| GET | `/api/exports/:id/duplicate-check?type=&destApiKey=&destOrgId=` | 重複チェック |
| POST | `/api/imports` | インポート実行 `{exportId, type, items, destApiKey?, destOrgId?, destScope?}` |
| POST | `/api/csv-imports` | CSVファイル取込 (multipart/form-data: file, type) |

---

## コーディング規約

### TypeScript 共通
- 厳格モード (`strict: true`)
- `any` 型禁止 — `unknown` を使い必要に応じてキャスト
- デコレーターで使う型は `import type` で別途インポート

### NestJS (バックエンド)
- モジュール単位で機能を分離
- DTOで `class-validator` バリデーション
- サービスはビジネスロジックのみ (HTTPと分離)
- `AllExceptionsFilter` でグローバルエラーハンドリング
- 型エイリアスをデコレーター引数に直接使用しない → `string` で受けてキャスト

### React (フロントエンド)
- 関数コンポーネント + Hooks
- 非同期処理は `void asyncFn()` で明示
- APIサービスを `src/services/api.ts` に集約

---

## DBスキーマ概要

| テーブル | 内容 |
|---------|------|
| `exports` | エクスポートジョブ管理 |
| `sessions` | エクスポートしたセッション履歴 |
| `knowledges` | エクスポートした Knowledge |
| `playbooks` | エクスポートした Playbooks |
| `skills` | エクスポートした Skills |

マイグレーションは `src/backend/prisma/migrations/` で管理。

---

## Devin API v1 / v3 対応メモ

### v1 API (Legacy)
- `apk_*` / `apk_user_*` キーで利用
- エンドポイント: `GET /v1/sessions`, `GET /v1/knowledge`, `GET /v1/playbooks`
- ページング: offset-based (`offset`, `limit`)
- レスポンス形式:
  - sessions: `{ sessions: [...] }`
  - knowledge: `{ knowledge: [{ id, name, body, trigger_description }], folders: [...] }`
  - playbooks: `[{ playbook_id, title, body }]` (直接配列)
- sub-org 選択: **不可** (APIキー自体が org スコープを決定)

### v3 API
- `cog_*` Service User Token で利用
- ページング: cursor-based (`first`, `after`, `end_cursor`, `has_next_page`)
- Organization 一覧: `GET /v3/enterprise/organizations` → `ManageOrganizations` 権限が必要
- org スコープ: `/v3/organizations/{org_id}/knowledge/notes` など
- enterprise スコープ: `/v3/enterprise/knowledge/notes` など
- Knowledge フィールド: `note_id`, `name`, `body`, `trigger` (v1 の `id`, `trigger_description` と異なる)
- 詳細調査結果: `issues/epic_004/investigation_result.md` 参照

### DevinApiService のデュアルモード
`detectApiKeyType(apiKey)` でキー種別を自動判定し v1/v3 メソッドを切り替え。
- v1: `getAllSessions`, `getAllKnowledges`, `getAllPlaybooks`, `createKnowledge`, `createPlaybook` など
- v3: `v3GetOrgKnowledges`, `v3GetEnterpriseKnowledges`, `v3GetOrgPlaybooks`, `v3CreateOrgKnowledge`, `v3CreateEnterpriseKnowledge` など
