/** バッチインポート用の型定義 */

export type ImportType = 'knowledge' | 'playbooks';
export type ImportScope = 'org' | 'enterprise';

export interface BatchImportOptions {
  type: ImportType;
  scope: ImportScope;
  orgId?: string;
  apiKey: string;
  file: string;
  dryRun: boolean;
  batchSize: number;
  delay: number;
}

export interface KnowledgeImportItem {
  name: string;
  body: string;
  trigger: string;
}

export interface PlaybookImportItem {
  title: string;
  body: string;
}

export type ImportItem = KnowledgeImportItem | PlaybookImportItem;

export interface CsvReadResult {
  items: ImportItem[];
  totalRows: number;
  skippedRows: number;
  warnings: string[];
}

export interface ImportResultItem {
  index: number;
  name: string;
  success: boolean;
  error?: string;
}

export interface ImportSummary {
  total: number;
  success: number;
  failed: number;
  skipped: number;
  errors: ImportResultItem[];
}
