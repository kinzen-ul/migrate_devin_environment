import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProgressBar } from '../components/ui/ProgressBar';

describe('ProgressBar', () => {
  it('should render with label and percentage', () => {
    render(<ProgressBar value={50} label="処理中..." />);
    expect(screen.getByText('処理中...')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('should clamp value to 0-100', () => {
    const { rerender } = render(<ProgressBar value={150} label="test" />);
    expect(screen.getByText('100%')).toBeInTheDocument();

    rerender(<ProgressBar value={-10} label="test" />);
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('should render without label', () => {
    render(<ProgressBar value={75} />);
    const bar = document.querySelector('[style*="width: 75%"]');
    expect(bar).toBeInTheDocument();
  });

  it('should apply custom className', () => {
    const { container } = render(<ProgressBar value={30} className="my-custom-class" />);
    expect(container.firstChild).toHaveClass('my-custom-class');
  });
});
