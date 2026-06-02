import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getExportStatus,
  getExportSummary,
  getPreviewData,
  checkDuplicates,
  executeImport,
} from '../services/api';
import type {
  DataType,
  DuplicateCheckResult,
  ExportStatus,
  ExportSummary,
  ImportAction,
  ImportDataType,
  ImportResult,
  PaginatedResult,
} from '../types';
import { Badge } from '../components/ui/Badge';
import { ProgressBar } from '../components/ui/ProgressBar';

const IMPORTABLE: DataType[] = ['knowledge', 'playbooks', 'skills'];
const PAGE_SIZE = 20;

interface RowItem {
  id: string;
  name: string;
  sub?: string;
}

function extractRows(type: DataType, data: unknown[]): RowItem[] {
  return data.map((item) => {
    const it = item as Record<string, unknown>;
    switch (type) {
      case 'sessions':
        return { id: it.id as string, name: (it.prompt as string) ?? '', sub: it.status as string };
      case 'knowledge':
        return { id: it.id as string, name: (it.title as string) ?? '', sub: it.content as string };
      case 'playbooks':
        return { id: it.id as string, name: (it.name as string) ?? '', sub: it.description as string };
      case 'skills':
        return { id: it.id as string, name: (it.name as string) ?? '', sub: it.description as string };
    }
  });
}

export function PreviewPage() {
  const { exportId } = useParams<{ exportId: string }>();
  const navigate = useNavigate();

  const [exportStatus, setExportStatus] = useState<ExportStatus | null>(null);
  const [summary, setSummary] = useState<ExportSummary | null>(null);
  const [activeType, setActiveType] = useState<DataType>('knowledge');
  const [paged, setPaged] = useState<PaginatedResult<unknown> | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dupResult, setDupResult] = useState<DuplicateCheckResult | null>(null);
  const [dupLoading, setDupLoading] = useState(false);
  const [actionMap, setActionMap] = useState<Map<string, ImportAction>>(new Map());
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importLoading, setImportLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // エクスポートステータスのポーリング
  useEffect(() => {
    if (!exportId) return;

    const poll = async () => {
      const status = await getExportStatus(exportId).catch(() => null);
      if (status) {
        setExportStatus(status);
        if (status.status === 'completed') {
          if (pollRef.current) clearInterval(pollRef.current);
          const sum = await getExportSummary(exportId).catch(() => null);
          setSummary(sum);
        }
        if (status.status === 'failed') {
          if (pollRef.current) clearInterval(pollRef.current);
        }
      }
    };

    void poll();
    pollRef.current = setInterval(() => void poll(), 2000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [exportId]);

  // タブ変更時にデータ取得
  useEffect(() => {
    if (!exportId || exportStatus?.status !== 'completed') return;
    setPage(1);
    setSelected(new Set());
    setDupResult(null);
    setActionMap(new Map());
    setImportResult(null);
    void loadData(1, '');
  }, [activeType, exportStatus?.status]);

  const loadData = async (p: number, s: string) => {
    if (!exportId) return;
    const res = await getPreviewData(exportId, activeType, p, PAGE_SIZE, s || undefined).catch(() => null);
    setPaged(res);
  };

  const handleSearch = (val: string) => {
    setSearch(val);
    setPage(1);
    void loadData(1, val);
  };

  const handlePage = (p: number) => {
    setPage(p);
    void loadData(p, search);
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (!paged) return;
    const rows = extractRows(activeType, paged.data);
    const allIds = rows.map((r) => r.id);
    if (allIds.every((id) => selected.has(id))) {
      setSelected((prev) => {
        const next = new Set(prev);
        allIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelected((prev) => new Set([...prev, ...allIds]));
    }
  };

  const handleDupCheck = async () => {
    if (!exportId || !IMPORTABLE.includes(activeType)) return;
    setDupLoading(true);
    try {
      const res = await checkDuplicates(exportId, activeType);
      setDupResult(res);
      // デフォルトアクション: 重複あり→skip、なし→create
      const defaultActions = new Map<string, ImportAction>();
      res.results.forEach((r) => {
        defaultActions.set(r.id, r.isDuplicate ? 'skip' : 'create');
      });
      setActionMap(defaultActions);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '重複チェックに失敗しました');
    } finally {
      setDupLoading(false);
    }
  };

  const handleImport = async () => {
    if (!exportId || selected.size === 0) return;
    setImportLoading(true);
    setError(null);
    try {
      const items = [...selected].map((id) => ({
        id,
        action: actionMap.get(id) ?? 'create',
      }));
      const res = await executeImport(exportId, activeType as ImportDataType, items);
      setImportResult(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'インポートに失敗しました');
    } finally {
      setImportLoading(false);
    }
  };

  if (!exportId) return <div>不正なURL</div>;

  // --- ポーリング中 ---
  if (!exportStatus || exportStatus.status === 'pending' || exportStatus.status === 'processing') {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-gray-900">エクスポート処理中...</h2>
        <ProgressBar value={exportStatus?.progress ?? 0} label={exportStatus?.currentStep ?? '準備中...'} />
        <p className="text-sm text-gray-500 font-mono">{exportId}</p>
      </div>
    );
  }

  if (exportStatus.status === 'failed') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-5">
        <p className="font-semibold text-red-700">エクスポートに失敗しました</p>
        <p className="text-sm text-red-500 mt-1">{exportStatus.error}</p>
        <button onClick={() => navigate('/export')} className="mt-3 text-sm text-blue-600 hover:underline">
          再試行
        </button>
      </div>
    );
  }

  const rows = paged ? extractRows(activeType, paged.data) : [];
  const isImportable = IMPORTABLE.includes(activeType);
  const dupMap = new Map(dupResult?.results.map((r) => [r.id, r]) ?? []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">プレビュー</h2>
          <p className="text-xs text-gray-400 font-mono mt-1">{exportId}</p>
        </div>
        <button onClick={() => navigate('/exports')} className="text-sm text-gray-500 hover:underline">
          ← 一覧に戻る
        </button>
      </div>

      {/* サマリー */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {(['sessions', 'knowledge', 'playbooks', 'skills'] as DataType[]).map((t) => (
            <button
              key={t}
              onClick={() => setActiveType(t)}
              className={`p-3 rounded-lg border text-left transition-colors ${
                activeType === t ? 'border-blue-400 bg-blue-50' : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              <p className="text-xs text-gray-500 capitalize">{t}</p>
              <p className="text-2xl font-bold text-gray-900">{summary.counts[t]}</p>
            </button>
          ))}
        </div>
      )}

      {/* 検索バー */}
      <div className="flex gap-3">
        <input
          type="text"
          placeholder="検索..."
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
          className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
        />
        {isImportable && (
          <button
            onClick={() => void handleDupCheck()}
            disabled={dupLoading}
            className="px-4 py-2 bg-yellow-500 hover:bg-yellow-600 disabled:bg-gray-300 text-white rounded-lg text-sm font-medium transition-colors"
          >
            {dupLoading ? '確認中...' : '重複チェック'}
          </button>
        )}
      </div>

      {/* 重複チェック結果 */}
      {dupResult && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm">
          <span className="font-medium">重複チェック結果: </span>
          {dupResult.duplicateCount}件の重複 / {dupResult.totalCount}件中
        </div>
      )}

      {/* データテーブル */}
      {paged && (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {isImportable && (
                    <th className="w-10 px-3 py-2">
                      <input type="checkbox" onChange={toggleAll}
                        checked={rows.length > 0 && rows.every((r) => selected.has(r.id))} />
                    </th>
                  )}
                  <th className="px-3 py-2 text-left font-medium text-gray-600">名前 / タイトル</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600 hidden sm:table-cell">内容</th>
                  {isImportable && dupResult && (
                    <>
                      <th className="px-3 py-2 text-left font-medium text-gray-600">重複</th>
                      <th className="px-3 py-2 text-left font-medium text-gray-600">アクション</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row) => {
                  const dup = dupMap.get(row.id);
                  return (
                    <tr key={row.id} className={selected.has(row.id) ? 'bg-blue-50' : 'hover:bg-gray-50'}>
                      {isImportable && (
                        <td className="px-3 py-2">
                          <input type="checkbox" checked={selected.has(row.id)} onChange={() => toggleSelect(row.id)} />
                        </td>
                      )}
                      <td className="px-3 py-2 max-w-xs truncate font-medium">{row.name}</td>
                      <td className="px-3 py-2 text-gray-400 max-w-xs truncate hidden sm:table-cell">{row.sub}</td>
                      {isImportable && dupResult && (
                        <>
                          <td className="px-3 py-2">
                            {dup?.isDuplicate ? <Badge variant="warning">重複</Badge> : <Badge variant="success">新規</Badge>}
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={actionMap.get(row.id) ?? 'create'}
                              onChange={(e) => setActionMap((prev) => new Map(prev).set(row.id, e.target.value as ImportAction))}
                              className="text-xs border border-gray-200 rounded px-2 py-1"
                            >
                              <option value="create">新規作成</option>
                              <option value="overwrite">上書き</option>
                              <option value="skip">スキップ</option>
                            </select>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ページネーション */}
          <div className="border-t border-gray-200 px-3 py-2 flex items-center justify-between text-xs text-gray-500">
            <span>全{paged.total}件</span>
            <div className="flex gap-1">
              {Array.from({ length: paged.totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => handlePage(p)}
                  className={`w-7 h-7 rounded ${page === p ? 'bg-blue-500 text-white' : 'hover:bg-gray-100'}`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* インポートボタン */}
      {isImportable && (
        <div className="flex gap-3">
          <button
            onClick={() => void handleImport()}
            disabled={importLoading || selected.size === 0}
            className="px-5 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white rounded-lg text-sm font-medium transition-colors"
          >
            {importLoading ? 'インポート中...' : `選択した${selected.size}件をインポート`}
          </button>
          {paged && paged.total > 0 && (
            <button
              onClick={() => {
                const allIds = rows.map((r) => r.id);
                setSelected(new Set(allIds));
              }}
              className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-medium transition-colors"
            >
              すべて選択
            </button>
          )}
        </div>
      )}

      {/* エラー表示 */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">{error}</div>
      )}

      {/* インポート結果 */}
      {importResult && (
        <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-3">
          <h3 className="font-semibold text-gray-800">インポート結果</h3>
          <div className="flex gap-4 text-sm">
            <span className="text-green-600">成功: {importResult.successCount}件</span>
            <span className="text-gray-500">スキップ: {importResult.skippedCount}件</span>
            <span className="text-red-500">失敗: {importResult.failedCount}件</span>
          </div>
          <div className="max-h-48 overflow-y-auto">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-gray-100">
                {importResult.logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-1 pr-3 max-w-xs truncate">{log.name}</td>
                    <td className="py-1 pr-3">{log.action}</td>
                    <td className="py-1">
                      <Badge variant={log.status === 'success' ? 'success' : log.status === 'skipped' ? 'default' : 'error'}>
                        {log.status}
                      </Badge>
                    </td>
                    {log.reason && <td className="py-1 pl-3 text-gray-400">{log.reason}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
