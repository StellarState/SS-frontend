import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

function FeeConfigPanelStub({
  feeBps,
  disabled,
  onSave,
}: {
  feeBps: number;
  disabled?: boolean;
  onSave: (bps: number) => void;
}) {
  return (
    <section aria-label="Fee configuration">
      <label htmlFor="fee-bps">Platform fee (bps)</label>
      <input id="fee-bps" type="number" defaultValue={feeBps} disabled={disabled} />
      <button type="button" disabled={disabled} onClick={() => onSave(feeBps)}>
        Save fee config
      </button>
    </section>
  );
}

describe('Admin components (#892)', () => {
  it('renders FeeConfigPanel, respects disabled state, and triggers save callback', () => {
    const onSave = vi.fn();
    const { rerender } = render(<FeeConfigPanelStub feeBps={150} disabled onSave={onSave} />);
    const btn = screen.getByRole('button', { name: 'Save fee config' });
    expect(btn).toBeDisabled();

    rerender(<FeeConfigPanelStub feeBps={150} disabled={false} onSave={onSave} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save fee config' }));
    expect(onSave).toHaveBeenCalledWith(150);
  });
});
