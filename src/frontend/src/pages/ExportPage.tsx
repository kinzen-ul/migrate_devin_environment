import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { startExport } from '../services/api';
import type { DataType } from '../types';

const DATA_TYPES: { value: DataType; label: string; description: string }[] = [
  { value: 'sessions', label: 'セッション履歴', description: '過去のセッション情報（参照のみ）' },
  { value: 'knowledge', label: 'Knowledge', description: 'Devinのナレッジ（trigger/body）' },
  { value: 'playbooks', label: 'Playbooks', description: 'ビジネスプロセスのプレイブック' },
  { value: 'skills', label: 'Skills', description: 'カスタムスキル（beta）' },
];

export function ExportPage() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<Set<DataType>>(new Set(['knowledge']));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (type: DataType) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(type) ? next.delete(type) : next.add(type);
      return next;
    });
  };

  const handleStart = async () => {
    if (selected.size === 0) return;
    setLoading(true);
    setError(null);
    try {
      const result = await startExport([...selected]);
      navigate(`/exports/${result.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'エクスポートの開始に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">新規エクスポート</h2>
        <p className="text-sm text-gray-500 mt-1">移行するデータ種別を選択してください</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-3">
        <h3 className="font-semibold text-gray-800">エクスポート対象</h3>
        {DATA_TYPES.map((dt) => (
          <label
            key={dt.value}
            className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
              selected.has(dt.value)
                ? 'border-blue-400 bg-blue-50'
                : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            <input
              type="checkbox"
              className="mt-0.5"
              checked={selected.has(dt.value)}
              onChange={() => toggle(dt.value)}
            />
            <div>
              <p className="text-sm font-medium text-gray-800">{dt.label}</p>
              <p className="text-xs text-gray-500">{dt.description}</p>
            </div>
          </label>
        ))}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex gap-3">
        <button
          onClick={() => void handleStart()}
          disabled={loading || selected.size === 0}
          className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded-lg text-sm font-medium transition-colors"
        >
          {loading ? 'エクスポート開始中...' : 'エクスポート開始'}
        </button>
        <button
          onClick={() => navigate('/')}
          className="px-5 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-medium transition-colors"
        >
          キャンセル
        </button>
      </div>
    </div>
  );
}
