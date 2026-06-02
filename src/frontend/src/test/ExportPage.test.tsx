import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ExportPage } from '../pages/ExportPage';
import * as api from '../services/api';

vi.mock('../services/api', () => ({
  startExport: vi.fn(),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('ExportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderPage = () =>
    render(
      <MemoryRouter>
        <ExportPage />
      </MemoryRouter>,
    );

  it('should render data type checkboxes', () => {
    renderPage();
    expect(screen.getByText('セッション履歴')).toBeInTheDocument();
    expect(screen.getByText('Knowledge')).toBeInTheDocument();
    expect(screen.getByText('Playbooks')).toBeInTheDocument();
    expect(screen.getByText('Skills')).toBeInTheDocument();
  });

  it('should have Knowledge checked by default', () => {
    renderPage();
    const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    // sessions=unchecked, knowledge=checked, playbooks=unchecked, skills=unchecked
    expect(checkboxes[1].checked).toBe(true);
  });

  it('should disable button when no type selected', async () => {
    renderPage();
    // knowledge はデフォルト選択されているのでチェックを外す
    const knowledgeLabel = screen.getByText('Knowledge').closest('label')!;
    fireEvent.click(knowledgeLabel);

    const button = screen.getByRole('button', { name: /エクスポート開始/ });
    expect(button).toBeDisabled();
  });

  it('should call startExport and navigate on success', async () => {
    vi.mocked(api.startExport).mockResolvedValueOnce({
      id: 'new-export-id',
      status: 'pending',
      exportTypes: ['knowledge'],
      totalItems: 0,
      progress: 0,
      createdAt: new Date().toISOString(),
    });

    renderPage();
    const button = screen.getByRole('button', { name: /エクスポート開始/ });
    fireEvent.click(button);

    await waitFor(() => {
      expect(api.startExport).toHaveBeenCalledWith(['knowledge']);
      expect(mockNavigate).toHaveBeenCalledWith('/exports/new-export-id');
    });
  });

  it('should show error message on API failure', async () => {
    vi.mocked(api.startExport).mockRejectedValueOnce(new Error('API接続エラー'));

    renderPage();
    const button = screen.getByRole('button', { name: /エクスポート開始/ });
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('API接続エラー')).toBeInTheDocument();
    });
  });
});
