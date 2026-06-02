import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  validateApiKey,
  listOrganizations,
  startExport,
  getExportStatus,
  getPreviewData,
  getAllPreviewData,
  executeImport,
} from '../services/api';
import type {
  DataType,
  ExportStatus,
  ImportDataType,
  ImportResult,
  ImportScope,
  OrgInfo,
} from '../types';
import { ProgressBar } from '../components/ui/ProgressBar';

// -------------------------
// 型定義
// -------------------------
export type MigrationTab = 'playbooks' | 'knowledge' | 'sessions';

interface PanelItem {
  id: string;
  name: string;
  sub?: string;
}

type ValidState = 'idle' | 'checking' | 'valid' | 'invalid';

const TAB_LABEL: Record<MigrationTab, string> = {
  playbooks: 'Playbooks',
  knowledge: 'Knowledge',
  sessions: 'Session履歴',
};

const TAB_DATA_TYPE: Record<MigrationTab, DataType> = {
  playbooks: 'playbooks',
  knowledge: 'knowledge',
  sessions: 'sessions',
};

// -------------------------
// CSV ユーティリティ
// -------------------------
function toCsvRow(cols: string[]): string {
  return cols.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',');
}

function downloadCsv(filename: string, rows: string[][]): void {
  const header = rows[0];
  const body = rows.slice(1);
  const bom = '\uFEFF';
  const content = bom + [header, ...body].map(toCsvRow).join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function itemsToCsvRows(tab: MigrationTab, items: PanelItem[]): string[][] {
  switch (tab) {
    case 'playbooks':
      return [
        ['名前', '説明'],
        ...items.map((i) => [i.name, i.sub ?? '']),
      ];
    case 'knowledge':
      return [
        ['タイトル (Trigger)', '内容 (Body)'],
        ...items.map((i) => [i.name, i.sub ?? '']),
      ];
    case 'sessions':
      return [
        ['タイトル', 'ステータス'],
        ...items.map((i) => [i.name, i.sub ?? '']),
      ];
  }
}

// -------------------------
// データ型から表示用アイテムへ変換
// -------------------------
function toPanel(tab: MigrationTab, raw: unknown[]): PanelItem[] {
  return raw.map((r) => {
    const item = r as Record<string, unknown>;
    switch (tab) {
      case 'playbooks':
        return {
          id: item.id as string,
          name: (item.name as string) ?? '',
          sub: (item.description as string) ?? '',
        };
      case 'knowledge':
        return {
          id: item.id as string,
          name: (item.title as string) ?? '',
          sub: (item.content as string) ?? '',
        };
      case 'sessions':
        return {
          id: item.id as string,
          name: (item.prompt as string) ?? '',
          sub: (item.status as string) ?? '',
        };
    }
  });
}

// -------------------------
// APIキー入力コンポーネント
// -------------------------
interface ApiKeyInputProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onValidate: () => void;
  validState: ValidState;
  disabled?: boolean;
}

function ApiKeyInput({ label, value, onChange, onValidate, validState, disabled }: ApiKeyInputProps) {
  const stateColor =
    validState === 'valid'
      ? 'text-green-600'
      : validState === 'invalid'
      ? 'text-red-600'
      : validState === 'checking'
      ? 'text-blue-500'
      : 'text-gray-400';
  const stateText =
    validState === 'valid'
      ? '有効'
      : validState === 'invalid'
      ? '無効'
      : validState === 'checking'
      ? '確認中...'
      : '';

  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-gray-600">{label}</label>
      <div className="flex gap-2 items-center">
        <input
          type="password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="apk_... / apk_user_... / cog_..."
          className="flex-1 text-sm border border-gray-300 rounded px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-400"
          disabled={disabled}
        />
        <button
          onClick={onValidate}
          disabled={!value || disabled || validState === 'checking'}
          className="px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 disabled:opacity-40 text-gray-700 rounded border border-gray-300 transition-colors whitespace-nowrap"
        >
          検証
        </button>
        {stateText && (
          <span className={`text-xs font-medium ${stateColor} whitespace-nowrap`}>{stateText}</span>
        )}
      </div>
    </div>
  );
}

// -------------------------
// Org 入力コンポーネント
// apk_* キー: テキスト入力（手動入力）
// cog_* キー: ドロップダウン（一覧取得できた場合）+ フォールバックでテキスト入力
// -------------------------
interface OrgInputProps {
  /** cog_* キーで取得した組織一覧。空の場合はテキスト入力表示 */
  orgs: OrgInfo[];
  value: string;
  onChange: (orgId: string) => void;
  loading?: boolean;
  role: 'source' | 'destination';
  destScope?: ImportScope;
  onScopeChange?: (scope: ImportScope) => void;
}

function OrgInput({ orgs, value, onChange, loading, role, destScope, onScopeChange }: OrgInputProps) {
  const label = role === 'source' ? 'Organization / Sub-org（任意）' : 'インポート先 Organization（任意）';
  const placeholder = role === 'source' ? 'org 名 または org ID を入力' : 'org 名 または org ID を入力';

  return (
    <div className="mt-2 space-y-1.5">
      <div className="space-y-1">
        <label className="text-xs font-medium text-gray-600">{label}</label>

        {loading && (
          <p className="text-xs text-blue-500">組織一覧を取得中...</p>
        )}

        {!loading && orgs.length > 0 ? (
          /* cog_* キーで組織一覧が取得できた場合: ドロップダウン */
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full text-sm border border-gray-300 rounded px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white"
          >
            {role === 'source' && (
              <option value="">全体 (指定なし)</option>
            )}
            {role === 'destination' && (
              <option value="">指定なし</option>
            )}
            {orgs.map((org) => (
              <option key={org.org_id} value={org.org_id}>
                {org.name} ({org.org_id})
              </option>
            ))}
          </select>
        ) : !loading ? (
          /* apk_* キーまたは一覧取得不可の場合: テキスト入力 */
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full text-sm border border-gray-300 rounded px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
        ) : null}
      </div>

      {/* インポート先のみ: スコープ選択（cog_* キーの場合のみ有効） */}
      {role === 'destination' && onScopeChange && (
        <div className="space-y-1">
          <label className="text-xs font-medium text-gray-600">インポート先スコープ</label>
          <div className="flex gap-3">
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="radio"
                name="destScope"
                value="org"
                checked={destScope === 'org'}
                onChange={() => onScopeChange('org')}
              />
              <span>指定 org のみ</span>
            </label>
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="radio"
                name="destScope"
                value="enterprise"
                checked={destScope === 'enterprise'}
                onChange={() => onScopeChange('enterprise')}
              />
              <span>Enterprise 全体共有</span>
            </label>
          </div>
          {destScope === 'enterprise' && (
            <p className="text-xs text-orange-600 bg-orange-50 rounded px-2 py-1">
              Enterprise 全体共有として作成されます（全 org から参照可能）
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// -------------------------
// アイテムリスト（左パネル）
// -------------------------
interface ExportItemListProps {
  items: PanelItem[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
}

function ExportItemList({ items, selectedIds, onToggle, onToggleAll }: ExportItemListProps) {
  const allSelected = items.length > 0 && items.every((i) => selectedIds.has(i.id));

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 border-b border-gray-200 flex-shrink-0">
        <input
          type="checkbox"
          checked={allSelected}
          onChange={onToggleAll}
          className="w-4 h-4"
        />
        <span className="text-xs text-gray-500">全選択 ({selectedIds.size}/{items.length})</span>
      </div>
      <div className="flex-1 overflow-y-auto">
        {items.map((item) => (
          <label
            key={item.id}
            className={`flex items-start gap-3 px-3 py-2 cursor-pointer border-b border-gray-100 hover:bg-blue-50 transition-colors ${
              selectedIds.has(item.id) ? 'bg-blue-50' : ''
            }`}
          >
            <input
              type="checkbox"
              checked={selectedIds.has(item.id)}
              onChange={() => onToggle(item.id)}
              className="mt-0.5 w-4 h-4 flex-shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
              {item.sub && (
                <p className="text-xs text-gray-400 truncate mt-0.5">{item.sub}</p>
              )}
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}

// -------------------------
// アイテムリスト（右パネル）
// -------------------------
interface ImportItemListProps {
  items: PanelItem[];
  onRemove: (id: string) => void;
}

function ImportItemList({ items, onRemove }: ImportItemListProps) {
  return (
    <div className="flex-1 overflow-y-auto">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex items-start gap-2 px-3 py-2 border-b border-gray-100 hover:bg-gray-50"
        >
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
            {item.sub && (
              <p className="text-xs text-gray-400 truncate mt-0.5">{item.sub}</p>
            )}
          </div>
          <button
            onClick={() => onRemove(item.id)}
            className="flex-shrink-0 text-gray-400 hover:text-red-500 transition-colors text-sm leading-none px-1"
            title="削除"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

// -------------------------
// メインコンポーネント
// -------------------------
export function MigrationPage() {
  const { tab } = useParams<{ tab: MigrationTab }>();
  const navigate = useNavigate();
  const activeTab: MigrationTab = (tab as MigrationTab) ?? 'playbooks';
  const dataType = TAB_DATA_TYPE[activeTab];

  // --- 左パネル: エクスポート ---
  const [srcKey, setSrcKey] = useState('');
  const [srcValid, setSrcValid] = useState<ValidState>('idle');
  const [srcKeyType, setSrcKeyType] = useState<'v1' | 'v3'>('v1');
  const [srcOrgs, setSrcOrgs] = useState<OrgInfo[]>([]);
  const [srcOrgId, setSrcOrgId] = useState('');
  const [srcOrgsLoading, setSrcOrgsLoading] = useState(false);
  const [exportStatus, setExportStatus] = useState<ExportStatus | null>(null);
  const [exportId, setExportId] = useState<string | null>(null);
  const [exportItems, setExportItems] = useState<PanelItem[]>([]);
  const [exportPage, setExportPage] = useState(1);
  const [exportTotal, setExportTotal] = useState(0);
  const [exportLoading, setExportLoading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // --- 右パネル: インポート ---
  const [importItems, setImportItems] = useState<PanelItem[]>([]);
  const [destKey, setDestKey] = useState('');
  const [destValid, setDestValid] = useState<ValidState>('idle');
  const [destKeyType, setDestKeyType] = useState<'v1' | 'v3'>('v1');
  const [destOrgs, setDestOrgs] = useState<OrgInfo[]>([]);
  const [destOrgId, setDestOrgId] = useState('');
  const [destScope, setDestScope] = useState<ImportScope>('org');
  const [destOrgsLoading, setDestOrgsLoading] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const PAGE_SIZE = 30;

  // タブ切替時にリセット
  useEffect(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    setExportStatus(null);
    setExportId(null);
    setExportItems([]);
    setExportPage(1);
    setExportTotal(0);
    setExportLoading(false);
    setExportError(null);
    setSelectedIds(new Set());
    setSrcOrgId('');
    setImportItems([]);
    setImportResult(null);
    setImportError(null);
    setDestOrgId('');
    setDestScope('org');
  }, [activeTab]);

  // エクスポートステータスのポーリング
  useEffect(() => {
    if (!exportId) return;
    if (exportStatus?.status === 'completed' || exportStatus?.status === 'failed') return;

    const poll = async () => {
      const status = await getExportStatus(exportId).catch(() => null);
      if (!status) return;
      setExportStatus(status);
      if (status.status === 'completed') {
        if (pollRef.current) clearInterval(pollRef.current);
        await loadPage(1);
      }
      if (status.status === 'failed') {
        if (pollRef.current) clearInterval(pollRef.current);
      }
    };

    void poll();
    pollRef.current = setInterval(() => void poll(), 2000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [exportId, exportStatus?.status]);

  const loadPage = async (p: number) => {
    if (!exportId) return;
    setExportLoading(true);
    try {
      const res = await getPreviewData<unknown>(exportId, dataType, p, PAGE_SIZE);
      setExportItems(toPanel(activeTab, res.data));
      setExportTotal(res.total);
      setExportPage(p);
    } finally {
      setExportLoading(false);
    }
  };

  // --- 左パネル操作 ---
  const handleValidateSrc = async () => {
    setSrcValid('checking');
    setSrcOrgs([]);
    setSrcOrgId('');
    setSrcKeyType('v1');
    try {
      const res = await validateApiKey(srcKey, 'source');
      const kt = res.keyType ?? 'v1';
      setSrcKeyType(kt);
      setSrcValid(res.valid ? 'valid' : 'invalid');

      // v3 かつ有効な場合は org 一覧を取得
      if (res.valid && kt === 'v3') {
        setSrcOrgsLoading(true);
        try {
          const { organizations } = await listOrganizations(srcKey);
          setSrcOrgs(organizations);
          if (organizations.length === 1) setSrcOrgId(organizations[0].org_id);
        } catch {
          // org 一覧取得失敗は警告のみ (ManageOrganizations 権限がない場合など)
        } finally {
          setSrcOrgsLoading(false);
        }
      }
    } catch {
      setSrcValid('invalid');
    }
  };

  const handleExport = async () => {
    if (!srcKey) return;
    setExportError(null);
    setExportItems([]);
    setExportTotal(0);
    setSelectedIds(new Set());
    setExportId(null);
    setExportStatus(null);
    setImportItems([]);
    setImportResult(null);

    try {
      const orgId = srcKeyType === 'v3' ? (srcOrgId || undefined) : undefined;
      const res = await startExport([dataType], srcKey, orgId);
      setExportId(res.id);
      setExportStatus(res);
    } catch (e: unknown) {
      setExportError(e instanceof Error ? e.message : 'エクスポートに失敗しました');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    const allIds = exportItems.map((i) => i.id);
    const allSelected = allIds.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        allIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => new Set([...prev, ...allIds]));
    }
  };

  const handleSendToRight = () => {
    const toAdd = exportItems.filter((i) => selectedIds.has(i.id));
    setImportItems((prev) => {
      const existingIds = new Set(prev.map((i) => i.id));
      const newItems = toAdd.filter((i) => !existingIds.has(i.id));
      return [...prev, ...newItems];
    });
  };

  const handleSendAllToRight = async () => {
    if (!exportId) return;
    setExportLoading(true);
    try {
      const all = await getAllPreviewData<unknown>(exportId, dataType);
      const items = toPanel(activeTab, all);
      setImportItems(items);
    } catch (e: unknown) {
      setExportError(e instanceof Error ? e.message : 'データの取得に失敗しました');
    } finally {
      setExportLoading(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (!exportId) return;
    setExportLoading(true);
    try {
      const all = await getAllPreviewData<unknown>(exportId, dataType);
      const items = toPanel(activeTab, all);
      const rows = itemsToCsvRows(activeTab, items);
      downloadCsv(`${activeTab}_export.csv`, rows);
    } catch (e: unknown) {
      setExportError(e instanceof Error ? e.message : 'CSVダウンロードに失敗しました');
    } finally {
      setExportLoading(false);
    }
  };

  // --- 右パネル操作 ---
  const handleValidateDest = async () => {
    setDestValid('checking');
    setDestOrgs([]);
    setDestOrgId('');
    setDestKeyType('v1');
    try {
      const res = await validateApiKey(destKey, 'destination');
      const kt = res.keyType ?? 'v1';
      setDestKeyType(kt);
      setDestValid(res.valid ? 'valid' : 'invalid');

      if (res.valid && kt === 'v3') {
        setDestOrgsLoading(true);
        try {
          const { organizations } = await listOrganizations(destKey);
          setDestOrgs(organizations);
          if (organizations.length === 1) setDestOrgId(organizations[0].org_id);
        } catch {
          // org 一覧取得失敗は警告のみ
        } finally {
          setDestOrgsLoading(false);
        }
      }
    } catch {
      setDestValid('invalid');
    }
  };

  const handleRemoveImportItem = (id: string) => {
    setImportItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleImport = async () => {
    if (!exportId || importItems.length === 0) return;
    setImportLoading(true);
    setImportError(null);
    try {
      const items = importItems.map((i) => ({ id: i.id, action: 'create' as const }));
      const orgId = destKeyType === 'v3' && destScope === 'org' ? (destOrgId || undefined) : undefined;
      const scope = destKeyType === 'v3' ? destScope : undefined;
      const res = await executeImport(
        exportId,
        activeTab as ImportDataType,
        items,
        destKey || undefined,
        orgId,
        scope,
      );
      setImportResult(res);
    } catch (e: unknown) {
      setImportError(e instanceof Error ? e.message : 'インポートに失敗しました');
    } finally {
      setImportLoading(false);
    }
  };

  const handleDownloadImportCsv = () => {
    const rows = itemsToCsvRows(activeTab, importItems);
    downloadCsv(`${activeTab}_import.csv`, rows);
  };

  const isImporting = activeTab !== 'sessions';
  const isExporting = exportStatus?.status === 'processing' || exportStatus?.status === 'pending';
  const isCompleted = exportStatus?.status === 'completed';

  return (
    <div className="flex h-[calc(100vh-49px)]">
      {/* ====== 左パネル: エクスポート ====== */}
      <div className="flex-1 flex flex-col border-r border-gray-200 min-w-0">
        {/* ヘッダ */}
        <div className="bg-blue-50 border-b border-blue-100 px-4 py-3 flex-shrink-0">
          <h2 className="text-sm font-bold text-blue-800 mb-3">エクスポート環境（移行元）</h2>
          <ApiKeyInput
            label="APIキー"
            value={srcKey}
            onChange={(v) => { setSrcKey(v); setSrcValid('idle'); setSrcOrgs([]); setSrcOrgId(''); setSrcKeyType('v1'); }}
            onValidate={() => void handleValidateSrc()}
            validState={srcValid}
          />
          {/* APIキー検証済みの場合は常に org 入力を表示（apk_* はテキスト入力、cog_* はドロップダウン） */}
          {srcValid === 'valid' && (
            <OrgInput
              orgs={srcOrgs}
              value={srcOrgId}
              onChange={setSrcOrgId}
              loading={srcOrgsLoading}
              role="source"
            />
          )}
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => void handleExport()}
              disabled={!srcKey || isExporting}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white text-sm font-medium rounded transition-colors"
            >
              {isExporting ? 'エクスポート中...' : 'エクスポート開始'}
            </button>
          </div>
        </div>

        {/* プログレス */}
        {isExporting && exportStatus && (
          <div className="px-4 py-3 border-b border-gray-100 flex-shrink-0">
            <ProgressBar
              value={exportStatus.progress}
              label={exportStatus.currentStep ?? '処理中...'}
            />
          </div>
        )}

        {/* エラー */}
        {exportError && (
          <div className="px-4 py-2 bg-red-50 text-red-700 text-xs border-b border-red-100 flex-shrink-0">
            {exportError}
          </div>
        )}

        {/* 失敗 */}
        {exportStatus?.status === 'failed' && (
          <div className="px-4 py-3 bg-red-50 text-red-700 text-sm border-b border-red-100 flex-shrink-0">
            エクスポートに失敗しました: {exportStatus.error}
          </div>
        )}

        {/* 完了時: リスト */}
        {isCompleted && (
          <>
            <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between flex-shrink-0">
              <span className="text-xs text-gray-600">取得件数: <strong>{exportTotal}</strong>件</span>
              <div className="flex gap-2">
                <button
                  onClick={() => void handleDownloadCsv()}
                  disabled={exportLoading}
                  className="px-3 py-1 text-xs font-medium bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded transition-colors"
                >
                  CSVダウンロード
                </button>
                {isImporting && (
                  <>
                    <button
                      onClick={handleSendToRight}
                      disabled={selectedIds.size === 0}
                      className="px-3 py-1 text-xs font-medium bg-white border border-gray-300 hover:bg-gray-50 disabled:opacity-40 text-gray-700 rounded transition-colors"
                    >
                      選択を追加 →
                    </button>
                    <button
                      onClick={() => void handleSendAllToRight()}
                      disabled={exportLoading}
                      className="px-3 py-1 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded transition-colors"
                    >
                      全件追加 →
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <ExportItemList
                items={exportItems}
                selectedIds={selectedIds}
                onToggle={toggleSelect}
                onToggleAll={toggleAll}
              />
            </div>

            {/* ページネーション */}
            {exportTotal > PAGE_SIZE && (
              <div className="flex items-center justify-center gap-3 px-4 py-2 border-t border-gray-200 flex-shrink-0">
                <button
                  onClick={() => void loadPage(exportPage - 1)}
                  disabled={exportPage <= 1 || exportLoading}
                  className="px-3 py-1 text-xs bg-white border border-gray-300 rounded disabled:opacity-40 hover:bg-gray-50"
                >
                  ←
                </button>
                <span className="text-xs text-gray-500">
                  {exportPage} / {Math.ceil(exportTotal / PAGE_SIZE)}ページ
                </span>
                <button
                  onClick={() => void loadPage(exportPage + 1)}
                  disabled={exportPage >= Math.ceil(exportTotal / PAGE_SIZE) || exportLoading}
                  className="px-3 py-1 text-xs bg-white border border-gray-300 rounded disabled:opacity-40 hover:bg-gray-50"
                >
                  →
                </button>
              </div>
            )}
          </>
        )}

        {/* 空状態 */}
        {!exportId && !exportError && (
          <div className="flex-1 flex items-center justify-center text-gray-300 text-sm">
            APIキーを入力してエクスポートを開始してください
          </div>
        )}
      </div>

      {/* ====== 右パネル: インポート ====== */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* ヘッダ */}
        <div className="bg-green-50 border-b border-green-100 px-4 py-3 flex-shrink-0">
          <h2 className="text-sm font-bold text-green-800 mb-3">インポート環境（移行先）</h2>
          {isImporting ? (
            <>
              <ApiKeyInput
                label="APIキー"
                value={destKey}
                onChange={(v) => { setDestKey(v); setDestValid('idle'); setDestOrgs([]); setDestOrgId(''); setDestKeyType('v1'); }}
                onValidate={() => void handleValidateDest()}
                validState={destValid}
              />
              {destKeyType === 'v3' && (
                <OrgSelector
                  orgs={destOrgs}
                  selectedOrgId={destOrgId}
                  onChange={setDestOrgId}
                  loading={destOrgsLoading}
                  role="destination"
                  destScope={destScope}
                  onScopeChange={setDestScope}
                />
              )}
              <div className="mt-3">
                <button
                  onClick={() => void handleImport()}
                  disabled={importItems.length === 0 || importLoading || !exportId}
                  className="px-4 py-1.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white text-sm font-medium rounded transition-colors"
                >
                  {importLoading ? 'インポート中...' : 'インポート実行'}
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-green-700">Session履歴はCSVダウンロードのみ対応しています</p>
          )}
        </div>

        {/* インポート結果 */}
        {importResult && (
          <div className="px-4 py-3 bg-green-50 border-b border-green-100 flex-shrink-0">
            <p className="text-sm font-semibold text-green-800 mb-1">インポート完了</p>
            <div className="flex gap-4 text-xs">
              <span className="text-green-700">成功: <strong>{importResult.successCount}</strong>件</span>
              <span className="text-yellow-700">スキップ: <strong>{importResult.skippedCount}</strong>件</span>
              <span className="text-red-700">失敗: <strong>{importResult.failedCount}</strong>件</span>
            </div>
          </div>
        )}

        {/* インポートエラー */}
        {importError && (
          <div className="px-4 py-2 bg-red-50 text-red-700 text-xs border-b border-red-100 flex-shrink-0">
            {importError}
          </div>
        )}

        {/* リスト上部ツールバー */}
        {importItems.length > 0 && (
          <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between flex-shrink-0">
            <span className="text-xs text-gray-600">インポート対象: <strong>{importItems.length}</strong>件</span>
            <button
              onClick={handleDownloadImportCsv}
              className="px-3 py-1 text-xs font-medium bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded transition-colors"
            >
              CSVダウンロード
            </button>
          </div>
        )}

        {/* インポートアイテムリスト */}
        {importItems.length > 0 ? (
          <ImportItemList items={importItems} onRemove={handleRemoveImportItem} />
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-300 text-sm">
            {isImporting
              ? '左パネルでデータを選択し「追加」してください'
              : '左パネルでエクスポートしたデータをCSVでダウンロードできます'}
          </div>
        )}
      </div>
    </div>
  );
}
