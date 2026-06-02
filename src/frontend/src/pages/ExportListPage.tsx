import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listExports, deleteExport } from '../services/api';
import type { ExportStatus } from '../types';
import { Badge } from '../components/ui/Badge';

const sourceBadge = (sourceEnv?: string) => {
  if (sourceEnv === 'csv') {
    return <Badge variant="info">CSV取込</Badge>;
  }
  return null;
};

const statusVariant = (s: ExportStatus['status']) => {
  if (s === 'completed') return 'success';
  if (s === 'failed') return 'error';
  if (s === 'processing') return 'info';
  return 'default';
};

export function ExportListPage() {
  const [exports, setExports] = useState<ExportStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await listExports();
      setExports(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const handleDelete = async (id: string) => {
    if (!window.confirm('このエクスポートデータを削除しますか？')) return;
    await deleteExport(id);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">エクスポート履歴</h2>
          <p className="text-sm text-gray-500 mt-1">保存されたエクスポートデータ一覧</p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/csv-import"
            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium"
          >
            CSV取込
          </Link>
          <Link
            to="/export"
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
          >
            新規エクスポート
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-gray-500">読み込み中...</div>
      ) : exports.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-gray-400">
          <p>エクスポートデータがありません</p>
          <Link to="/export" className="text-blue-600 hover:underline text-sm mt-2 block">
            新規エクスポートを開始
          </Link>
        </div>
      ) : (
        <div className="space-y-2">
          {exports.map((exp) => (
            <div key={exp.id} className="bg-white border border-gray-200 rounded-lg p-4 flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={statusVariant(exp.status)}>{exp.status}</Badge>
                  {sourceBadge(exp.sourceEnv)}
                  {exp.exportTypes.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>
                <p className="text-xs text-gray-400 mt-1 font-mono truncate">{exp.id}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {new Date(exp.createdAt).toLocaleString('ja-JP')} ・ {exp.totalItems}件
                </p>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                {exp.status === 'completed' && (
                  <Link
                    to={`/exports/${exp.id}`}
                    className="px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 rounded transition-colors"
                  >
                    プレビュー
                  </Link>
                )}
                <button
                  onClick={() => void handleDelete(exp.id)}
                  className="px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded transition-colors"
                >
                  削除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
