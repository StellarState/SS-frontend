# Test Coverage Policy & Baseline

`vitest.config.ts` includes `app/**/*.tsx` in V8 coverage reporting so Next.js
page components are tracked alongside `lib/`, `hooks/`, `context/`, and
`components/`.

## Current Thresholds

Configured in `vitest.config.ts` (`autoUpdate: false` so thresholds cannot drop
silently):

- **Statements**: 40%
- **Branches**: 35%
- **Functions**: 40%
- **Lines**: 40%

## Baseline History

- **Issue #806 (initial coverage setup)**: 50% across statements, branches,
  functions, and lines with `app/**/*.tsx` excluded.
- **Issue #872 (pages included)**: Removed the `app/**/*.tsx` exclusion,
  extracted pure fee/CSV logic from `app/fees/page.tsx` (`lib/fees.ts`) and
  `app/admin/revenue/page.tsx` (`lib/revenueExport.ts`), and added unit tests
  for branching pages (`app/(auth)/connect-wallet/page.tsx`,
  `app/admin/page.tsx`). Thresholds were set to 40% statements/functions/lines
  and 35% branches to account for the newly included App Router pages.

## Raising Thresholds

1. Extract non-trivial branching or calculation logic out of `app/**/page.tsx`
   into `lib/` or `hooks/` modules and cover them with unit tests.
2. Add page-level tests using `renderWithProviders` from `@/lib/testing` for
   pages that retain UI branching (loading, error, empty, tab, or role states).
3. Run `npm run test:coverage` and inspect `coverage/coverage-summary.json`.
4. Raise `coverage.thresholds` in `vitest.config.ts` in 2–5% increments to
   match the new floor and update this document.
