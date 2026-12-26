# Security Headers & Content Security Policy

StellarSettle configures HTTP security headers for all routes in [`next.config.mjs`](../next.config.mjs) via [`lib/security-headers.mjs`](../lib/security-headers.mjs).

## Configured Headers

| Header | Value | Purpose |
| --- | --- | --- |
| `X-Frame-Options` | `DENY` | Prevents clickjacking by disallowing framing |
| `X-Content-Type-Options` | `nosniff` | Prevents MIME-type sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limits referrer leakage on cross-origin requests |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), interest-cohort=()` | Disables unused browser hardware/tracking APIs |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Enforces HTTPS for 2 years |
| `Content-Security-Policy-Report-Only` | See below | Audits script, style, font, and network origins without breaking production |

## Content Security Policy (Report-Only)

The CSP currently runs in **Report-Only** mode (`Content-Security-Policy-Report-Only`) so any unexpected third-party or wallet extension interactions can be observed before switching to enforcement (`Content-Security-Policy`).

Key directives:
- **`script-src`**: `'self'` plus the SHA-256 hash of the pre-paint preferences script (`buildPreferencesScript()` in `lib/preferences-script.ts`). `'unsafe-eval'` is only included in non-production environments for Next.js dev tooling.
- **`style-src`**: `'self' 'unsafe-inline' https://fonts.googleapis.com`
- **`font-src`**: `'self' data: https://fonts.gstatic.com`
- **`img-src`**: `'self' data: blob: https:`
- **`connect-src`**: `'self'`, the configured `NEXT_PUBLIC_API_URL` origin, Stellar Horizon (`horizon-testnet.stellar.org`, `horizon.stellar.org`, `NEXT_PUBLIC_STELLAR_HORIZON_URL`, `NEXT_PUBLIC_PRICE_HORIZON_URL`), Soroban RPC, and Sentry (`*.ingest.sentry.io`, `*.ingest.us.sentry.io`, `sentry.io`).
- **`frame-ancestors`**: `'none'`
- **`object-src`**: `'none'`

## Wallet Extensions

Browser wallet extensions (such as Freighter) inject content scripts in an isolated execution world and communicate via `window.postMessage`, which works under this CSP without relaxing `script-src` to `'unsafe-inline'`.

## Updating the Preferences Script

If you modify `buildPreferencesScript()` in `lib/preferences-script.ts`, update `PREFERENCES_SCRIPT_SHA256` in `lib/security-headers.mjs`. The unit test in `lib/__tests__/security-headers.test.ts` verifies that the hash matches.
