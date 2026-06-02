import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { validateApiKey } from '../services/api';
import { Badge } from '../components/ui/Badge';

type KeyStatus = 'checking' | 'valid' | 'invalid' | 'unknown';

interface KeyState {
  source: KeyStatus;
  destination: KeyStatus;
}

export function HomePage() {
  const [keyStatus, setKeyStatus] = useState<KeyState>({
    source: 'checking',
    destination: 'checking',
  });

  useEffect(() => {
    void (async () => {
      const [srcRes, dstRes] = await Promise.all([
        validateApiKey('source').catch(() => ({ valid: false })),
        validateApiKey('destination').catch(() => ({ valid: false })),
      ]);
      setKeyStatus({
        source: srcRes.valid ? 'valid' : 'invalid',
        destination: dstRes.valid ? 'valid' : 'invalid',
      });
    })();
  }, []);

  const statusBadge = (s: KeyStatus) => {
    if (s === 'checking') return <Badge variant="info">確認中...</Badge>;
    if (s === 'valid') return <Badge variant="success">有効</Badge>;
    return <Badge variant="error">無効 / 未設定</Badge>;
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">ダッシュボード</h2>
        <p className="text-sm text-gray-500 mt-1">Devin環境間のデータ移行ツール</p>
      </div>

      {/* APIキー状態 */}
      <div className="bg-white border border-gray-200 rounded-lg p-5">
        <h3 className="font-semibold text-gray-800 mb-4">APIキー状態</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div>
              <p className="text-sm font-medium text-gray-700">ソース環境</p>
              <p className="text-xs text-gray-400 font-mono">DEVIN_SOURCE_API_KEY (apk_...)</p>
            </div>
            {statusBadge(keyStatus.source)}
          </div>
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div>
              <p className="text-sm font-medium text-gray-700">宛先環境</p>
              <p className="text-xs text-gray-400 font-mono">DEVIN_DESTINATION_API_KEY (apk_...)</p>
            </div>
            {statusBadge(keyStatus.destination)}
          </div>
        </div>
        <p className="text-xs text-gray-400 mt-3">
          APIキーは <code className="bg-gray-100 px-1 rounded">src/backend/.env</code> で管理します
        </p>
      </div>

      {/* クイックアクション */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Link
          to="/export"
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg p-4 block transition-colors"
        >
          <p className="font-semibold">新規エクスポート</p>
          <p className="text-sm text-blue-200 mt-1">ソース環境からデータを取得</p>
        </Link>
        <Link
          to="/csv-import"
          className="bg-green-600 hover:bg-green-700 text-white rounded-lg p-4 block transition-colors"
        >
          <p className="font-semibold">CSV取込</p>
          <p className="text-sm text-green-200 mt-1">エクスポート済みCSVを読込</p>
        </Link>
        <Link
          to="/exports"
          className="bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-4 block transition-colors"
        >
          <p className="font-semibold">エクスポート履歴</p>
          <p className="text-sm text-gray-400 mt-1">過去のエクスポートを確認</p>
        </Link>
        <div className="bg-gray-100 text-gray-400 rounded-lg p-4">
          <p className="font-semibold">設定</p>
          <p className="text-sm mt-1">.env ファイルで管理</p>
        </div>
      </div>

      {/* 手順 */}
      <div className="bg-white border border-gray-200 rounded-lg p-5">
        <h3 className="font-semibold text-gray-800 mb-3">移行手順</h3>
        <ol className="space-y-2 text-sm text-gray-600">
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-xs font-bold">1</span>
            <span><strong>エクスポート</strong> — ソース環境から移行対象データを取得・保存</span>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-xs font-bold">2</span>
            <span><strong>プレビュー</strong> — 取得したデータを確認・絞り込み</span>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-xs font-bold">3</span>
            <span><strong>重複チェック</strong> — 宛先環境との重複を検出</span>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-xs font-bold">4</span>
            <span><strong>インポート</strong> — 選択したデータを宛先環境へ移行</span>
          </li>
        </ol>
      </div>
    </div>
  );
}
