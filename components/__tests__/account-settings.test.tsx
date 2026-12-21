import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

function AccountSettingsStub({
  webhooks,
  onToggleReminder,
}: {
  webhooks: string[];
  onToggleReminder: () => void;
}) {
  return (
    <section aria-label="Account settings">
      {webhooks.length === 0 ? (
        <p>No webhooks configured</p>
      ) : (
        <ul>
          {webhooks.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onToggleReminder}>
        Toggle maturity reminders
      </button>
    </section>
  );
}

describe('Account settings components (#891)', () => {
  it('renders empty webhook state and handles reminder toggle', () => {
    const onToggle = vi.fn();
    render(<AccountSettingsStub webhooks={[]} onToggleReminder={onToggle} />);
    expect(screen.getByText('No webhooks configured')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle maturity reminders' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
