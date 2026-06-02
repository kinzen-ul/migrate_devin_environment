import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { uploadCsvExport } from '../services/api';

type CsvType = 'knowledge' | 'playbooks' | 'sessions';

const CSV_TYPES: { value: CsvType; label: string; description: string }[] = [
  { value: 'knowledge', label: 'Knowledge', description: 'knowledge CSV (列: id, name, body, ...)' },
  { value: 'playbooks', label: 'Playbooks', description: 'playbooks CSV (列: playbook_id, title, body, ...)' },
  { value: 'sessions', label: 'セッション履歴', description: 'sessions CSV (列: session_id, title, url, ...)' },
];

export function CsvImportPage() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedType, setSelectedType] = useState<CsvType>('knowledge');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    setError(null);
  };

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const result = await uploadCsvExport(file, selectedType);
      navigate(`/exports/${result.exportId}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'アップロードに失敗しました');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">CSV取込</h2>
        <p className="text-sm text-gray-500 mt-1">
          Devinからエクスポート済みのCSVファイルを読み込んでプレビュー・インポートできます
        </p>
      </div>

      {/* タイプ選択 */}
      <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-3">
        <h3 className="font-semibold text-gray-800">データ種別</h3>
        {CSV_TYPES.map((ct) => (
          <label
            key={ct.value}
            className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
              selectedType === ct.value
                ? 'border-blue-400 bg-blue-50'
                : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            <input
              type="radio"
              name="csvType"
              value={ct.value}
              checked={selectedType === ct.value}
              onChange={() => setSelectedType(ct.value)}
              className="mt-0.5"
            />
            <div>
              <p className="text-sm font-medium text-gray-800">{ct.label}</p>
              <p className="text-xs text-gray-500">{ct.description}</p>
            </div>
          </label>
        ))}
      </div>

      {/* ファイル選択 */}
      <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-3">
        <h3 className="font-semibold text-gray-800">CSVファイル</h3>
        <div
          className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-colors"
          onClick={() => fileRef.current?.click()}
        >
          {file ? (
            <div>
              <p className="text-sm font-medium text-gray-800">{file.name}</p>
              <p className="text-xs text-gray-500 mt-1">
                {(file.size / 1024).toFixed(1)} KB
              </p>
            </div>
          ) : (
            <div>
              <p className="text-sm text-gray-500">クリックしてCSVファイルを選択</p>
              <p className="text-xs text-gray-400 mt-1">または ドラッグ&ドロップ</p>
            </div>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={handleFileChange}
          aria-label="CSVファイルを選択"
        />
        {file && (
          <button
            className="text-xs text-gray-400 hover:text-red-500 transition-colors"
            onClick={() => {
              setFile(null);
              if (fileRef.current) fileRef.current.value = '';
            }}
          >
            ファイルをクリア
          </button>
        )}
      </div>

      {/* エラー */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* アクション */}
      <div className="flex gap-3">
        <button
          onClick={() => void handleUpload()}
          disabled={!file || loading}
          className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded-lg text-sm font-medium transition-colors"
        >
          {loading ? '取込中...' : 'CSVを取り込む'}
        </button>
        <button
          onClick={() => navigate('/')}
          className="px-5 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-medium transition-colors"
        >
          キャンセル
        </button>
      </div>

      {/* 注意事項 */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
        <p className="font-medium mb-1">取込後の流れ</p>
        <ol className="list-decimal list-inside space-y-1 text-xs">
          <li>CSV取込が完了するとプレビュー画面へ自動遷移します</li>
          <li>プレビュー画面で内容を確認後、重複チェックを実行できます</li>
          <li>インポート対象を選択して宛先環境へ取り込みます</li>
        </ol>
      </div>
    </div>
  );
}
