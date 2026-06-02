import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ExportListPage } from '../pages/ExportListPage';
import * as api from '../services/api';
import type { ExportStatus } from '../types';

vi.mock('../services/api', () => ({
  listExports: vi.fn(),
  deleteExport: vi.fn(),
}));

const mockExports: ExportStatus[] = [
  {
    id: 'export-1',
    status: 'completed',
    exportTypes: ['knowledge', 'playbooks'],
    totalItems: 10,
    progress: 100,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'export-2',
    status: 'failed',
    exportTypes: ['sessions'],
    totalItems: 0,
    progress: 0,
    createdAt: '2026-01-02T00:00:00.000Z',
  },
];

describe('ExportListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderPage = () =>
    render(
      <MemoryRouter>
        <ExportListPage />
      </MemoryRouter>,
    );

  it('should show loading state initially', () => {
    vi.mocked(api.listExports).mockResolvedValueOnce([]);
    renderPage();
    expect(screen.getByText('読み込み中...')).toBeInTheDocument();
  });

  it('should render list of exports', async () => {
    vi.mocked(api.listExports).mockResolvedValueOnce(mockExports);
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('export-1')).toBeInTheDocument();
      expect(screen.getByText('export-2')).toBeInTheDocument();
    });
  });

  it('should show empty state when no exports', async () => {
    vi.mocked(api.listExports).mockResolvedValueOnce([]);
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('エクスポートデータがありません')).toBeInTheDocument();
    });
  });

  it('should show preview link for completed exports', async () => {
    vi.mocked(api.listExports).mockResolvedValueOnce(mockExports);
    renderPage();

    await waitFor(() => {
      const links = screen.getAllByText('プレビュー');
      expect(links).toHaveLength(1); // completed のみ
    });
  });

  it('should delete export after confirmation', async () => {
    vi.mocked(api.listExports).mockResolvedValue(mockExports);
    vi.mocked(api.deleteExport).mockResolvedValueOnce(undefined);
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true);

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('export-1')).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByText('削除');
    fireEvent.click(deleteButtons[0]);

    await waitFor(() => {
      expect(api.deleteExport).toHaveBeenCalledWith('export-1');
    });
  });
});
