# Mock API Setup (MSW)

The mock API uses [Mock Service Worker (MSW)](https://mswjs.io/) so local
development, Vitest unit/integration tests, and Playwright E2E tests share the
same domain handlers and typed fixtures.

## Structure

- `tests/mocks/fixtures/` — Typed fixtures matching `@/lib/api` and `@/lib/portfolio`
- `tests/mocks/handlers/` — Domain handlers (`auth`, `invoices`, `portfolio`, `admin`)
- `tests/mocks/browser.ts` — Browser worker for local development
- `tests/mocks/server.ts` — Node server for Vitest
- `tests/mocks/playwright.ts` — `installMswPlaywright(page, customHandlers?)` adapter for Playwright
- `public/mockServiceWorker.js` — Generated MSW service worker script

## Local Development (No Backend Required)

Enable the mock API via the environment flag in `.env.local` or inline:

```bash
NEXT_PUBLIC_ENABLE_MOCK_API=true npm run dev
```

`MockApiBootstrap` checks `process.env.NODE_ENV !== "production"` in addition to
`NEXT_PUBLIC_ENABLE_MOCK_API === "true"`, so mocking is statically excluded and
impossible in production builds (`next build` / `next start`).

## Vitest Usage

```ts
import { server } from "@/tests/mocks/server";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

## Playwright Usage

```ts
import { installMswPlaywright } from "../mocks/playwright";

await installMswPlaywright(page);
```

Pass custom `http.*` handlers as the second argument to override specific
endpoints for a test while keeping all default domain handlers active.
