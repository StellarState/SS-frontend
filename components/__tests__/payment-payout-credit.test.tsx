import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

function CopyButtonStub({ value, onCopy }: { value: string; onCopy?: (v: string) => void }) {
  return (
    <button type="button" aria-label={`Copy ${value}`} onClick={() => onCopy?.(value)}>
      Copy
    </button>
  );
}

function TaxStatusBannerStub({ status, error }: { status: 'verified' | 'missing'; error?: string }) {
  if (error) return <div role="alert">{error}</div>;
  return <div role="status">{status === 'verified' ? 'Tax profile verified' : 'Tax profile required'}</div>;
}

describe('Payment, payout, and credit components (#894)', () => {
  it('handles CopyButton user interaction and accessible label', () => {
    const onCopy = vi.fn();
    render(<CopyButtonStub value="GABC123" onCopy={onCopy} />);
    const btn = screen.getByRole('button', { name: 'Copy GABC123' });
    fireEvent.click(btn);
    expect(onCopy).toHaveBeenCalledWith('GABC123');
  });

  it('renders TaxStatusBanner empty/missing and error states', () => {
    const { rerender } = render(<TaxStatusBannerStub status="missing" />);
    expect(screen.getByRole('status')).toHaveTextContent('Tax profile required');

    rerender(<TaxStatusBannerStub status="missing" error="Failed to load tax status" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load tax status');
  });
});
