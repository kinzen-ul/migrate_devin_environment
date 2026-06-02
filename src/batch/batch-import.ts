#!/usr/bin/env ts-node
/**
 * Devin CSV Batch Import CLI
 *
 * Usage:
 *   npx ts-node batch-import.ts --type knowledge --scope org --org-id <id> --file <path>
 *
 * パラメーター不足時は対話式で補完します。
 */
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { config } from 'dotenv';

import { DevinApiClient } from './devin-api-client';
import { readCsvFile } from './csv-reader';
import {
  BatchImportOptions,
  ImportType,
  ImportScope,
  ImportItem,
  KnowledgeImportItem,
  PlaybookImportItem,
  ImportSummary,
  ImportResultItem,
} from './types';

// .env を読み込み (backend の .env を参照)
config({ path: path.resolve(__dirname, '../backend/.env') });

// ─────────────────────────────────────────────
// readline ユーティリティ
// ─────────────────────────────────────────────

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

function promptWithDefault(question: string, defaultVal: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(`${question} [${defaultVal}]: `, (answer) => {
      resolve(answer.trim() || defaultVal);
    });
  });
}

function promptChoice(question: string, choices: string[]): Promise<string> {
  return new Promise((resolve) => {
    const choiceStr = choices.join('/');
    const ask = () => {
      rl.question(`${question} (${choiceStr}): `, (answer) => {
        const val = answer.trim().toLowerCase();
        if (choices.includes(val)) {
          resolve(val);
        } else {
          console.log(`  → "${val}" は無効です。${choiceStr} から選んでください。`);
          ask();
        }
      });
    };
    ask();
  });
}

// ─────────────────────────────────────────────
// CLI引数パース
// ─────────────────────────────────────────────

function parseArgs(): Partial<BatchImportOptions> & { help?: boolean } {
  const args = process.argv.slice(2);
  const opts: Partial<BatchImportOptions> & { help?: boolean } = {};

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--help':
      case '-h':
        opts.help = true;
        break;
      case '--type':
        opts.type = args[++i] as ImportType;
        break;
      case '--scope':
        opts.scope = args[++i] as ImportScope;
        break;
      case '--org-id':
        opts.orgId = args[++i];
        break;
      case '--api-key':
        opts.apiKey = args[++i];
        break;
      case '--file':
        opts.file = args[++i];
        break;
      case '--dry-run':
        opts.dryRun = true;
        break;
      case '--batch-size':
        opts.batchSize = parseInt(args[++i], 10);
        break;
      case '--delay':
        opts.delay = parseInt(args[++i], 10);
        break;
    }
  }

  return opts;
}

function showHelp(): void {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║           Devin CSV Batch Import CLI                      ║
╚═══════════════════════════════════════════════════════════╝

Usage:
  npx ts-node batch-import.ts [options]

Options:
  --type <knowledge|playbooks>   インポートタイプ (必須)
  --scope <org|enterprise>       インポート先スコープ (必須)
  --org-id <id>                  Organization ID (scope=org時に必須)
  --api-key <cog_xxx>            v3 API Key (省略時は.envから取得)
  --file <path>                  CSVファイルパス (必須)
  --dry-run                      API呼び出しせず検証のみ
  --batch-size <n>               バッチサイズ (デフォルト: 10)
  --delay <ms>                   バッチ間ディレイ (デフォルト: 1000)
  --help, -h                     このヘルプを表示

Examples:
  # Knowledge を特定 Org にインポート
  npx ts-node batch-import.ts \\
    --type knowledge --scope org --org-id <org_id> \\
    --file ../../resource/export/suntory-hd-poc_knowledge.csv

  # Playbooks を Enterprise にインポート (dry-run)
  npx ts-node batch-import.ts \\
    --type playbooks --scope enterprise --dry-run \\
    --file ../../resource/export/suntory-hd-poc_playbooks.csv

  # パラメーターなしで実行 → 対話式で入力
  npx ts-node batch-import.ts

Note:
  --api-key を省略すると src/backend/.env の DEVIN_DESTINATION_API_KEY を使用します。
  v3 Service User Token (cog_*) が必要です。v1 キー (apk_*) は非対応。
`);
}

// ─────────────────────────────────────────────
// 対話式パラメーター補完
// ─────────────────────────────────────────────

async function resolveOptions(
  partial: Partial<BatchImportOptions>,
): Promise<BatchImportOptions> {
  console.log('\n📋 Batch Import 設定\n');

  // type
  let type = partial.type;
  if (!type || !['knowledge', 'playbooks'].includes(type)) {
    type = (await promptChoice('  type?', ['knowledge', 'playbooks'])) as ImportType;
  }

  // scope
  let scope = partial.scope;
  if (!scope || !['org', 'enterprise'].includes(scope)) {
    scope = (await promptChoice('  scope?', ['org', 'enterprise'])) as ImportScope;
  }

  // org-id (scope=org の場合)
  let orgId = partial.orgId;
  if (scope === 'org' && !orgId) {
    orgId = await prompt('  org-id?: ');
    if (!orgId) {
      console.error('❌ scope=org の場合、org-id は必須です。');
      process.exit(1);
    }
  }

  // api-key
  let apiKey = partial.apiKey;
  if (!apiKey) {
    apiKey = process.env.DEVIN_DESTINATION_API_KEY || '';
    if (apiKey) {
      console.log(`  api-key: .env から取得 (${apiKey.substring(0, 8)}...)`);
    } else {
      apiKey = await prompt('  api-key (cog_xxx): ');
    }
  }

  if (!apiKey) {
    console.error('❌ API Key が指定されていません。--api-key または .env で設定してください。');
    process.exit(1);
  }

  if (!apiKey.startsWith('cog_')) {
    console.warn('⚠️  警告: v3 Service User Token (cog_*) が必要です。v1キー (apk_*) では scope 指定ができません。');
    const cont = await promptChoice('  続行しますか?', ['yes', 'no']);
    if (cont === 'no') process.exit(0);
  }

  // file
  let file = partial.file;
  if (!file) {
    const defaultFile =
      type === 'knowledge'
        ? '../../resource/export/suntory-hd-poc_knowledge.csv'
        : '../../resource/export/suntory-hd-poc_playbooks.csv';
    file = await promptWithDefault('  file?', defaultFile);
  }

  // ファイル存在チェック
  const resolvedFile = path.resolve(__dirname, file);
  if (!fs.existsSync(resolvedFile)) {
    console.error(`❌ ファイルが見つかりません: ${resolvedFile}`);
    process.exit(1);
  }

  // batch-size / delay
  const batchSize = partial.batchSize || 10;
  const delay = partial.delay || 1000;
  const dryRun = partial.dryRun || false;

  return { type, scope, orgId, apiKey, file: resolvedFile, dryRun, batchSize, delay };
}

// ─────────────────────────────────────────────
// バッチインポート実行
// ─────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getItemName(item: ImportItem, type: ImportType): string {
  if (type === 'knowledge') return (item as KnowledgeImportItem).name;
  return (item as PlaybookImportItem).title;
}

async function executeImport(
  client: DevinApiClient,
  items: ImportItem[],
  options: BatchImportOptions,
): Promise<ImportSummary> {
  const summary: ImportSummary = {
    total: items.length,
    success: 0,
    failed: 0,
    skipped: 0,
    errors: [],
  };

  const { type, scope, orgId, batchSize, delay } = options;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const name = getItemName(item, type);
    const progress = `[${i + 1}/${items.length}]`;

    process.stdout.write(`  ${progress} Creating ${type}: "${name.substring(0, 50)}" ... `);

    try {
      await callApi(client, item, type, scope, orgId);
      summary.success++;
      console.log('✅');
    } catch (err: unknown) {
      if (DevinApiClient.isAuthError(err)) {
        console.log('❌ AUTH ERROR');
        console.error(`\n🚫 認証エラーが発生しました。バッチを停止します。`);
        summary.failed++;
        summary.errors.push({
          index: i + 1,
          name,
          success: false,
          error: DevinApiClient.getErrorMessage(err),
        });
        // 残りをスキップ
        summary.skipped += items.length - i - 1;
        break;
      }

      // リトライ (429 Rate Limit)
      let retried = false;
      if (DevinApiClient.isRateLimitError(err)) {
        for (let attempt = 1; attempt <= 3; attempt++) {
          const backoff = Math.pow(2, attempt) * 1000;
          process.stdout.write(`⏳ (retry ${attempt}/3, wait ${backoff}ms) `);
          await sleep(backoff);
          try {
            await callApi(client, item, type, scope, orgId);
            summary.success++;
            console.log('✅');
            retried = true;
            break;
          } catch (retryErr: unknown) {
            if (!DevinApiClient.isRateLimitError(retryErr) || attempt === 3) {
              // Give up
            }
          }
        }
      }

      if (!retried) {
        summary.failed++;
        const errorMsg = DevinApiClient.getErrorMessage(err);
        console.log(`❌ ${errorMsg}`);
        summary.errors.push({ index: i + 1, name, success: false, error: errorMsg });
      }
    }

    // バッチ間ディレイ
    if ((i + 1) % batchSize === 0 && i + 1 < items.length) {
      await sleep(delay);
    }
  }

  return summary;
}

async function callApi(
  client: DevinApiClient,
  item: ImportItem,
  type: ImportType,
  scope: ImportScope,
  orgId?: string,
): Promise<void> {
  if (type === 'knowledge') {
    const k = item as KnowledgeImportItem;
    if (scope === 'org') {
      await client.createOrgKnowledge(orgId!, { name: k.name, body: k.body, trigger: k.trigger });
    } else {
      await client.createEnterpriseKnowledge({ name: k.name, body: k.body, trigger: k.trigger });
    }
  } else {
    const p = item as PlaybookImportItem;
    if (scope === 'org') {
      await client.createOrgPlaybook(orgId!, { title: p.title, body: p.body });
    } else {
      await client.createEnterprisePlaybook({ title: p.title, body: p.body });
    }
  }
}

// ─────────────────────────────────────────────
// ログ出力
// ─────────────────────────────────────────────

function writeErrorLog(summary: ImportSummary, options: BatchImportOptions): string | null {
  if (summary.errors.length === 0) return null;

  const logsDir = path.resolve(__dirname, '../../logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
  const logFile = path.join(logsDir, `batch-import-${timestamp}.log`);

  const lines = [
    `# Batch Import Error Log`,
    `# Date: ${new Date().toISOString()}`,
    `# Type: ${options.type}`,
    `# Scope: ${options.scope}${options.orgId ? ` (org_id: ${options.orgId})` : ''}`,
    `# File: ${options.file}`,
    `# Total: ${summary.total}, Success: ${summary.success}, Failed: ${summary.failed}, Skipped: ${summary.skipped}`,
    ``,
    ...summary.errors.map(
      (e) => `[ERROR] Row ${e.index}: Failed to create ${options.type} "${e.name}" - ${e.error}`,
    ),
  ];

  fs.writeFileSync(logFile, lines.join('\n'), 'utf-8');
  return logFile;
}

// ─────────────────────────────────────────────
// メイン
// ─────────────────────────────────────────────

async function main(): Promise<void> {
  const parsed = parseArgs();

  if (parsed.help) {
    showHelp();
    process.exit(0);
  }

  const options = await resolveOptions(parsed);
  rl.close();

  console.log('\n─────────────────────────────────────');
  console.log('📦 Batch Import Configuration:');
  console.log(`   Type:       ${options.type}`);
  console.log(`   Scope:      ${options.scope}${options.orgId ? ` (org_id: ${options.orgId})` : ''}`);
  console.log(`   File:       ${options.file}`);
  console.log(`   Dry-run:    ${options.dryRun}`);
  console.log(`   Batch size: ${options.batchSize}`);
  console.log(`   Delay:      ${options.delay}ms`);
  console.log('─────────────────────────────────────\n');

  // CSV 読み込み
  console.log('📂 CSVファイルを読み込み中...');
  const csvResult = readCsvFile(options.file, options.type);

  console.log(`   総行数:     ${csvResult.totalRows}`);
  console.log(`   有効件数:   ${csvResult.items.length}`);
  console.log(`   スキップ:   ${csvResult.skippedRows}`);

  if (csvResult.warnings.length > 0) {
    console.log(`\n⚠️  警告 (${csvResult.warnings.length}件):`);
    csvResult.warnings.slice(0, 10).forEach((w) => console.log(`   ${w}`));
    if (csvResult.warnings.length > 10) {
      console.log(`   ... 他 ${csvResult.warnings.length - 10} 件`);
    }
  }

  if (csvResult.items.length === 0) {
    console.log('\n⚠️  インポート対象が0件です。処理を終了します。');
    process.exit(0);
  }

  // プレビュー
  console.log(`\n📋 プレビュー (先頭5件):`);
  csvResult.items.slice(0, 5).forEach((item, i) => {
    const name = getItemName(item, options.type);
    if (options.type === 'knowledge') {
      const k = item as KnowledgeImportItem;
      console.log(`   ${i + 1}. "${name}" (trigger: "${k.trigger.substring(0, 40)}...")`);
    } else {
      console.log(`   ${i + 1}. "${name}"`);
    }
  });

  // dry-run
  if (options.dryRun) {
    console.log('\n✅ [DRY-RUN] 検証完了。API呼び出しは行いません。');
    process.exit(0);
  }

  // API キー検証
  console.log('\n🔑 APIキーを検証中...');
  const client = new DevinApiClient(options.apiKey);
  const valid = await client.validateKey();
  if (!valid) {
    console.error('❌ APIキーが無効です。cog_* 形式の有効なキーを指定してください。');
    process.exit(1);
  }
  console.log('   ✅ APIキー有効');

  // インポート実行
  console.log(`\n🚀 インポート開始 (${csvResult.items.length}件)...\n`);
  const summary = await executeImport(client, csvResult.items, options);

  // 結果サマリー
  console.log('\n─────────────────────────────────────');
  console.log('📊 結果サマリー:');
  console.log(`   成功: ${summary.success}`);
  console.log(`   失敗: ${summary.failed}`);
  console.log(`   スキップ: ${summary.skipped}`);
  console.log('─────────────────────────────────────');

  // エラーログ
  if (summary.errors.length > 0) {
    const logFile = writeErrorLog(summary, options);
    if (logFile) {
      console.log(`\n📝 エラーログ: ${logFile}`);
    }
  }

  if (summary.failed > 0) {
    process.exit(1);
  }

  console.log('\n✅ インポート完了!');
}

main().catch((err) => {
  console.error('❌ 予期しないエラー:', err);
  rl.close();
  process.exit(1);
});
