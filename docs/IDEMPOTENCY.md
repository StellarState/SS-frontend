# Idempotency-Key header contract (#880)

Money-moving actions — invest, bulk pay, settle, and claim — must never be
executed twice because of a rapid double-click, a retried request, or a
response lost in transit. The frontend guarantees the client half of that
contract; this document is the shared agreement the backend implements
against.

## What the frontend sends

Every request below carries an `Idempotency-Key: <uuid>` header:

| Action | Request(s) |
| --- | --- |
| Invest / top-up | `POST /invoices/:id/invest` |
| Bulk pay (per row) | `POST /seller/bulk-payments/prepare` and `POST /seller/bulk-payments/submit` — both steps of one row share the same key |
| Settle | `POST /invoices/:id/settle` |
| Claim | `POST /investor/settlements/:id/claim`, `POST /investor/settlements/batch-claim`, and the delegated-operator equivalents under `/operators/:address/settlements/…` |

Key lifecycle, enforced by `lib/idempotency.ts` (`IdempotentAction`):

- **One key per intent.** A key (UUID v4) is generated when the user first
  confirms an action with a given payload.
- **Rapid clicks send one request.** While a request is in flight, further
  clicks coalesce onto it; controls are also disabled and show a pending
  state.
- **Retries reuse the key.** If the request fails (network error, 5xx,
  wallet rejection after submission, …) and the user retries the same
  payload, the retry carries the identical key.
- **New intent, new key.** After a success, or if the payload changes
  (different invoice, amount, currency, row, …), the next submission gets
  a fresh key, so two distinct payments are never merged.
- **Controls recover after failure.** The pending state always clears, so
  the user can retry or change the payload.

## What the backend must do

- Deduplicate on `(authenticated account, endpoint, Idempotency-Key)`.
  The first request executes and its result (status + body, including any
  transaction hash) is stored against the key.
- A repeat request with the same key and the same payload returns the
  stored original result without executing the payment again.
- A repeat request with the same key but a **different** payload is a
  client bug: reject it (e.g. `422`) rather than guessing.
- A repeat that arrives while the original is still executing should
  either wait for the original result or return `409 Conflict`; it must
  not start a second execution.
- Retain keys long enough to cover realistic retry windows (at least
  24 hours recommended).
- Requests without the header keep working (older clients), but get no
  deduplication guarantee.
