## 🔍 Running CI Checks Locally

Before opening a PR to `dev`, run these checks:

```bash
# Lint (ESLint 9 flat config in eslint.config.mjs; `next lint` is deprecated)
npm run lint

# Type check
npx tsc --noEmit

# Build
npm run build

# Run tests
npm test
```

## 🧪 End-to-End Tests

Browser journeys live in `tests/e2e/` and run against a production build.
They mock the API and the wallet extension entirely — no real network or
wallet is required.

```bash
# Build first, then run the suite headlessly
npm run build
npm run test:e2e

# Open the HTML report
npx playwright show-report playwright-report
```

Traces are retained on failure and uploaded as CI artifacts
(`playwright-traces`), so a failing journey can be inspected with
`npx playwright show-trace test-results/<trace.zip>`.