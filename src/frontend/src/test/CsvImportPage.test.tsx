import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CsvImportPage } from '../pages/CsvImportPage';
import * as api from '../services/api';

vi.mock('../services/api', () => ({
  uploadCsvExport: vi.fn(),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('CsvImportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderPage = () =>
    render(
      <MemoryRouter>
        <CsvImportPage />
      </MemoryRouter>,
    );

  it('初期レンダリング: フォーム要素が表示される', () => {
    renderPage();
    expect(screen.getByText('CSV取込')).toBeInTheDocument();
    expect(screen.getByText('Knowledge')).toBeInTheDocument();
    expect(screen.getByText('Playbooks')).toBeInTheDocument();
    expect(screen.getByText('セッション履歴')).toBeInTheDocument();
    expect(screen.getByText('CSVを取り込む')).toBeInTheDocument();
  });

  it('ファイル未選択時はアップロードボタンが disabled', () => {
    renderPage();
    const button = screen.getByRole('button', { name: /CSVを取り込む/ });
    expect(button).toBeDisabled();
  });

  it('タイプ選択: ラジオボタンで knowledge がデフォルト選択', () => {
    renderPage();
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    // knowledge が最初に来る
    expect(radios[0].value).toBe('knowledge');
    expect(radios[0].checked).toBe(true);
  });

  it('アップロード成功: API が呼ばれ navigate が実行される', async () => {
    vi.mocked(api.uploadCsvExport).mockResolvedValueOnce({
      exportId: 'csv-export-123',
      type: 'knowledge',
      totalItems: 5,
      status: 'completed',
    });

    renderPage();

    // ファイルをセット
    const input = screen.getByLabelText('CSVファイルを選択');
    const file = new File(['id,name\n1,test\n'], 'test.csv', { type: 'text/csv' });
    fireEvent.change(input, { target: { files: [file] } });

    // ボタン有効化確認
    const button = screen.getByRole('button', { name: /CSVを取り込む/ });
    expect(button).not.toBeDisabled();

    fireEvent.click(button);

    await waitFor(() => {
      expect(api.uploadCsvExport).toHaveBeenCalledWith(file, 'knowledge');
      expect(mockNavigate).toHaveBeenCalledWith('/exports/csv-export-123');
    });
  });

  it('アップロード失敗: エラーメッセージが表示される', async () => {
    vi.mocked(api.uploadCsvExport).mockRejectedValueOnce(new Error('サーバーエラー'));

    renderPage();

    const input = screen.getByLabelText('CSVファイルを選択');
    const file = new File(['id,name\n1,test\n'], 'error.csv', { type: 'text/csv' });
    fireEvent.change(input, { target: { files: [file] } });

    const button = screen.getByRole('button', { name: /CSVを取り込む/ });
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('サーバーエラー')).toBeInTheDocument();
    });
  });
});
