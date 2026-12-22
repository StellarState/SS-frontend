/**
 * Security headers and Content Security Policy (CSP) configuration (#797).
 *
 * Kept in a standalone .mjs module so both next.config.mjs and Vitest unit
 * tests can import the exact same header definitions without TypeScript
 * compilation overhead.
 */

/**
 * SHA-256 hash of the inline pre-paint preferences script emitted by
 * `buildPreferencesScript()` in `lib/preferences-script.ts`.
 * Verified by `lib/__tests__/security-headers.test.ts`.
 */
export const PREFERENCES_SCRIPT_SHA256 =
  "sha256-bkwnXP9l5kgVfnLI/XUEmMgjsy6tjOJxb65w10/JS40=";

function toOrigin(url) {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Build CSP directives covering the app, backend API, Stellar Horizon,
 * Sentry error reporting, Google Fonts, and browser wallet extensions.
 */
export function buildCspDirectives(options = {}) {
  const {
    apiUrl = process.env.NEXT_PUBLIC_API_URL,
    horizonUrl = process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL,
    priceHorizonUrl = process.env.NEXT_PUBLIC_PRICE_HORIZON_URL,
    isDev = process.env.NODE_ENV !== "production",
    preferencesScriptHash = PREFERENCES_SCRIPT_SHA256,
  } = options;

  const connectSources = new Set([
    "'self'",
    "https://horizon-testnet.stellar.org",
    "https://horizon.stellar.org",
    "https://soroban-testnet.stellar.org",
    "https://mainnet.sorobanrpc.com",
    "https://*.ingest.sentry.io",
    "https://*.ingest.us.sentry.io",
    "https://sentry.io",
  ]);

  for (const candidate of [apiUrl, horizonUrl, priceHorizonUrl]) {
    const origin = toOrigin(candidate);
    if (origin) connectSources.add(origin);
  }

  if (isDev) {
    connectSources.add("ws:");
    connectSources.add("wss:");
    connectSources.add("http://localhost:*");
  }

  const scriptSources = [
    "'self'",
    `'${preferencesScriptHash}'`,
  ];
  if (isDev) {
    scriptSources.push("'unsafe-eval'");
  }

  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src ${Array.from(connectSources).join(" ")}`,
    "frame-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
}

export function buildCspHeader(options = {}) {
  return buildCspDirectives(options).join("; ");
}

/**
 * Returns the full set of HTTP security headers applied to all routes.
 * CSP starts in Report-Only mode so violations can be observed in production
 * before enforcing `Content-Security-Policy`.
 */
export function getSecurityHeaders(options = {}) {
  return [
    {
      key: "X-Frame-Options",
      value: "DENY",
    },
    {
      key: "X-Content-Type-Options",
      value: "nosniff",
    },
    {
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
    {
      key: "Content-Security-Policy-Report-Only",
      value: buildCspHeader(options),
    },
  ];
}
