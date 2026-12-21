# API Client Architecture (`lib/api`)

All backend HTTP calls live under `lib/api/` and are organized by domain.

## Where New Endpoints Belong

1. **Choose the matching domain module** under `lib/api/` (for example:
   `invoices.ts`, `investments.ts`, `payouts.ts`, `issuers.ts`, `kyc.ts`,
   `notifications.ts`, `admin.ts`, `keys.ts`, `resale.ts`, `pools.ts`,
   `account.ts`, `protocol.ts`, or one of the feature-specific modules).
2. **Keep types beside their functions** in the same domain module (or in
   `lib/api/schemas.ts` when inferred from a Zod schema).
3. **Never add new functions or types directly to `lib/api/index.ts`.**
   `lib/api/index.ts` is strictly a re-export barrel so existing imports from
   `@/lib/api` continue to work without merge conflicts.
4. **Avoid circular imports:** domain modules may import from `./shared`,
   `./schemas`, and `./validation`, and must never import from `./index`.
5. **Co-locate tests beside their module** as `lib/api/<module>.test.ts`.

## Shared HTTP Client, Timeouts & Cancellation

- Use `apiClient` / `apiRequest` from `@/lib/api/shared` for all API requests.
  Direct `fetch()` calls and direct reads of `NEXT_PUBLIC_API_URL` outside
  `lib/api/shared.ts` are forbidden by ESLint.
- `API_BASE` is read in a single place (`lib/api/shared.ts`) from
  `NEXT_PUBLIC_API_URL` (defaulting to `"/api"`).
- Every request enforces a documented default timeout of **15 seconds**
  (`DEFAULT_REQUEST_TIMEOUT_MS = 15_000`). Timed-out requests reject with
  `ApiTimeoutError` (an `ApiError` subclass with status `408`).
- Every read (`GET`) function accepts an optional `signal?: AbortSignal` and
  forwards it to `apiClient`. React Query hooks should pass `({ signal })` so
  in-flight requests are cancelled when a component unmounts or a query key
  changes. Cancelled requests reject with `AbortError` and do not trigger error
  toasts.
- State-changing requests (React Query mutations) have `retry: false` configured
  globally in `components/providers.tsx` so they are never retried automatically.

## Runtime Response Validation

- Core invoice, investment, and payout responses are validated at the API
  boundary using Zod schemas in `lib/api/schemas.ts` and `validateApiResponse`
  in `lib/api/validation.ts`.
- TypeScript types for those responses are inferred directly from the schemas
  via `z.infer`.
- Schema mismatches throw `ApiValidationError` naming the failing field(s)
  and report scrubbed metadata (without sensitive values) to Sentry.
