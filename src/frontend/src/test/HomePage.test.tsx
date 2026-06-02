import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomePage } from '../pages/HomePage';
import * as api from '../services/api';

vi.mock('../services/api', () => ({
  validateApiKey: vi.fn(),
}));

describe('HomePage', () => {
  it('should render heading and steps', () => {
    vi.mocked(api.validateApiKey).mockResolvedValue({ target: 'source', valid: true });
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByText('ダッシュボード')).toBeInTheDocument();
    expect(screen.getByText('新規エクスポート')).toBeInTheDocument();
    expect(screen.getByText('エクスポート')).toBeInTheDocument();
    expect(screen.getByText('プレビュー')).toBeInTheDocument();
    expect(screen.getByText('重複チェック')).toBeInTheDocument();
    expect(screen.getByText('インポート')).toBeInTheDocument();
  });

  it('should show valid badges when API keys are valid', async () => {
    vi.mocked(api.validateApiKey).mockResolvedValue({ target: 'source', valid: true });

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      const badges = screen.getAllByText('有効');
      expect(badges.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('should show invalid badges when API keys are invalid', async () => {
    vi.mocked(api.validateApiKey).mockResolvedValue({ target: 'source', valid: false });

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      const badges = screen.getAllByText('無効 / 未設定');
      expect(badges.length).toBeGreaterThanOrEqual(1);
    });
  });
});
