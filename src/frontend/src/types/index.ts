// ============================================================
// 共通型定義
// ============================================================

export type DataType = 'sessions' | 'knowledge' | 'playbooks' | 'skills';
export type ImportDataType = 'knowledge' | 'playbooks' | 'skills';
export type ImportAction = 'skip' | 'overwrite' | 'create';

// --- エクスポート ---
export interface ExportStatus {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  exportTypes: DataType[];
  totalItems: number;
  progress: number;
  currentStep?: string;
  error?: string;
  createdAt: string;
  sourceEnv?: string; // "source" | "csv" など
}

// --- CSV インポート ---
export interface CsvImportResult {
  exportId: string;
  type: string;
  totalItems: number;
  status: 'completed';
}

// --- プレビュー ---
export interface ExportSummary {
  exportId: string;
  counts: Record<DataType, number>;
  createdAt: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SessionItem {
  id: string;
  exportId: string;
  devinId: string;
  prompt: string;
  status: string;
  createdAt: string;
  metadata: string;
}

export interface KnowledgeItem {
  id: string;
  exportId: string;
  devinId: string;
  title: string;
  content: string;
  folder?: string;
  createdAt: string;
  metadata: string;
}

export interface PlaybookItem {
  id: string;
  exportId: string;
  devinId: string;
  name: string;
  description?: string;
  content: string;
  createdAt: string;
  metadata: string;
}

export interface SkillItem {
  id: string;
  exportId: string;
  devinId: string;
  name: string;
  description?: string;
  content: string;
  createdAt: string;
  metadata: string;
}

// --- 重複チェック ---
export interface DuplicateResult {
  id: string;
  devinId: string;
  name: string;
  isDuplicate: boolean;
  matchedId?: string;
  matchedName?: string;
}

export interface DuplicateCheckResult {
  exportId: string;
  type: DataType;
  results: DuplicateResult[];
  duplicateCount: number;
  totalCount: number;
}

// --- インポート ---
export interface ImportItem {
  id: string;
  action: ImportAction;
}

export interface ImportLogEntry {
  id: string;
  name: string;
  action: ImportAction;
  status: 'success' | 'skipped' | 'failed';
  reason?: string;
  destId?: string;
}

export interface ImportResult {
  exportId: string;
  type: ImportDataType;
  logs: ImportLogEntry[];
  successCount: number;
  skippedCount: number;
  failedCount: number;
}

// --- APIバリデーション ---
export interface ApiValidateResult {
  target: string;
  valid: boolean;
  /** cog_* キーなら 'v3'、それ以外は 'v1' */
  keyType?: 'v3' | 'v1';
}

// --- Organization (v3 API) ---
export interface OrgInfo {
  org_id: string;
  name: string;
}

export interface ListOrganizationsResult {
  organizations: OrgInfo[];
}

/** インポート先スコープ (v3 のみ) */
export type ImportScope = 'org' | 'enterprise';
