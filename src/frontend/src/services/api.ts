import axios from 'axios';
import type {
  ApiValidateResult,
  CsvImportResult,
  DataType,
  DuplicateCheckResult,
  ExportStatus,
  ExportSummary,
  ImportDataType,
  ImportItem,
  ImportResult,
  ImportScope,
  ListOrganizationsResult,
  PaginatedResult,
} from '../types';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3001',
  timeout: 30000,
});

// ---- API検証 ----
export const validateApiKey = async (
  apiKey: string,
  target: 'source' | 'destination' = 'source',
): Promise<ApiValidateResult> => {
  const res = await api.get<ApiValidateResult>('/api/devin/validate', {
    params: { target, apiKey },
  });
  return res.data;
};

// ---- Organization 一覧 (v3 cog_* キー専用) ----
export const listOrganizations = async (
  apiKey: string,
): Promise<ListOrganizationsResult> => {
  const res = await api.get<ListOrganizationsResult>('/api/devin/organizations', {
    params: { apiKey },
  });
  return res.data;
};

// ---- エクスポート ----
export const listExports = async (): Promise<ExportStatus[]> => {
  const res = await api.get<ExportStatus[]>('/api/exports');
  return res.data;
};

export const startExport = async (
  types: DataType[],
  sourceApiKey?: string,
  sourceOrgId?: string,
): Promise<ExportStatus> => {
  const res = await api.post<ExportStatus>('/api/exports', {
    types,
    sourceApiKey,
    sourceOrgId,
  });
  return res.data;
};

export const getExportStatus = async (exportId: string): Promise<ExportStatus> => {
  const res = await api.get<ExportStatus>(`/api/exports/${exportId}/status`);
  return res.data;
};

export const deleteExport = async (exportId: string): Promise<void> => {
  await api.delete(`/api/exports/${exportId}`);
};

// ---- プレビュー ----
export const getExportSummary = async (exportId: string): Promise<ExportSummary> => {
  const res = await api.get<ExportSummary>(`/api/exports/${exportId}/preview/summary`);
  return res.data;
};

export const getPreviewData = async <T>(
  exportId: string,
  type: DataType,
  page = 1,
  limit = 20,
  search?: string,
): Promise<PaginatedResult<T>> => {
  const res = await api.get<PaginatedResult<T>>(
    `/api/exports/${exportId}/preview/data`,
    { params: { type, page, limit, search } },
  );
  return res.data;
};

export const getAllPreviewData = async <T>(
  exportId: string,
  type: DataType,
): Promise<T[]> => {
  const all: T[] = [];
  let page = 1;
  const limit = 100;
  while (true) {
    const res = await getPreviewData<T>(exportId, type, page, limit);
    all.push(...res.data);
    if (page >= res.totalPages) break;
    page++;
  }
  return all;
};

// ---- 重複チェック ----
export const checkDuplicates = async (
  exportId: string,
  type: DataType,
  destApiKey?: string,
  destOrgId?: string,
): Promise<DuplicateCheckResult> => {
  const res = await api.get<DuplicateCheckResult>(
    `/api/exports/${exportId}/duplicate-check`,
    { params: { type, destApiKey, destOrgId } },
  );
  return res.data;
};

// ---- CSV インポート ----
export const uploadCsvExport = async (
  file: File,
  type: 'knowledge' | 'playbooks' | 'sessions',
): Promise<CsvImportResult> => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('type', type);
  const res = await api.post<CsvImportResult>('/api/csv-imports', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

// ---- インポート ----
export const executeImport = async (
  exportId: string,
  type: ImportDataType,
  items: ImportItem[],
  destApiKey?: string,
  destOrgId?: string,
  destScope?: ImportScope,
): Promise<ImportResult> => {
  const res = await api.post<ImportResult>('/api/imports', {
    exportId,
    type,
    items,
    destApiKey,
    destOrgId,
    destScope,
  });
  return res.data;
};
