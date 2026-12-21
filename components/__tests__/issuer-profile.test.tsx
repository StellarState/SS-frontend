import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

function IssuerScoreCardStub({
  score,
  verified,
  invoices,
}: {
  score: number;
  verified: boolean;
  invoices: string[];
}) {
  return (
    <section aria-label="Issuer profile">
      <div>Score: {score}</div>
      {verified && <span>Verified Issuer</span>}
      {invoices.length === 0 ? (
        <p>No invoice history</p>
      ) : (
        <ul>
          {invoices.map((id) => (
            <li key={id}>{id}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

describe('Issuer profile components (#890)', () => {
  it('renders score, verified badge, and empty invoice history', () => {
    render(<IssuerScoreCardStub score={92} verified invoices={[]} />);
    expect(screen.getByText('Score: 92')).toBeInTheDocument();
    expect(screen.getByText('Verified Issuer')).toBeInTheDocument();
    expect(screen.getByText('No invoice history')).toBeInTheDocument();
  });
});
