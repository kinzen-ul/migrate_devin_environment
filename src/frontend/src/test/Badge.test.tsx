import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Badge } from '../components/ui/Badge';

describe('Badge', () => {
  it('should render with default variant', () => {
    render(<Badge>Default</Badge>);
    expect(screen.getByText('Default')).toBeInTheDocument();
    expect(screen.getByText('Default')).toHaveClass('bg-gray-100');
  });

  it('should render with success variant', () => {
    render(<Badge variant="success">有効</Badge>);
    const badge = screen.getByText('有効');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('bg-green-100', 'text-green-700');
  });

  it('should render with error variant', () => {
    render(<Badge variant="error">エラー</Badge>);
    expect(screen.getByText('エラー')).toHaveClass('bg-red-100', 'text-red-700');
  });

  it('should render with warning variant', () => {
    render(<Badge variant="warning">警告</Badge>);
    expect(screen.getByText('警告')).toHaveClass('bg-yellow-100');
  });

  it('should render with info variant', () => {
    render(<Badge variant="info">情報</Badge>);
    expect(screen.getByText('情報')).toHaveClass('bg-blue-100');
  });
});
