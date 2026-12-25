import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";

const httpUrl = z.string().url().refine((value) => {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}, "Expected an HTTP(S) URL without credentials");

const sentryDsn = z.string().url().refine((value) => {
  try {
    const url = new URL(value);
    // A Sentry DSN has its public project key as URL username.
    return (url.protocol === "https:" || url.protocol === "http:") && !url.password;
  } catch {
    return false;
  }
}, "Expected an HTTP(S) monitoring DSN without a password");

const apiBase = z.union([
  httpUrl,
  z.string().regex(/^\/(?![\/\\])[^\\?#]*$/, "Expected a same-origin absolute path"),
]);
const switchValue = z.enum(["true", "false"]).transform((value) => value === "true");
const network = z.enum(["testnet", "mainnet"]);
const contract = z.string().refine(StrKey.isValidContract, "Expected a valid Stellar contract ID");

const schema = z.object({
  NEXT_PUBLIC_API_URL: apiBase.optional(),
  NEXT_PUBLIC_API_VERSION: z.string().regex(/^v\d+$/).optional(),
  NEXT_PUBLIC_STELLAR_NETWORK: network.default("testnet"),
  NEXT_PUBLIC_STELLAR_HORIZON_URL: httpUrl.optional(),
  NEXT_PUBLIC_PRICE_HORIZON_URL: httpUrl.optional(),
  NEXT_PUBLIC_ESCROW_CONTRACT_ID: contract.optional(),
  NEXT_PUBLIC_TOKEN_CONTRACT_ID: contract.optional(),
  NEXT_PUBLIC_ENABLE_ANALYTICS: switchValue.optional(),
  NEXT_PUBLIC_ENABLE_NOTIFICATIONS: switchValue.optional(),
  NEXT_PUBLIC_DEMO_MODE: switchValue.optional(),
  NEXT_PUBLIC_ENABLE_DEMO: switchValue.optional(),
  NEXT_PUBLIC_SENTRY_DSN: sentryDsn.optional(),
  NEXT_PUBLIC_SENTRY_RELEASE: z.string().min(1).optional(),
  VITE_SENTRY_DSN: sentryDsn.optional(),
  VITE_SENTRY_RELEASE: z.string().min(1).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  npm_package_version: z.string().min(1).optional(),
});

export type Environment = z.output<typeof schema>;

export function parseEnvironment(values: Record<string, string | undefined>): Environment {
  // Empty optional .env entries are equivalent to unset entries.
  const normalized = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, value === "" ? undefined : value]),
  );
  const result = schema.safeParse(normalized);
  if (!result.success) {
    const keys = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    // Values can contain tokens or other private data. Name keys only.
    throw new Error(`Invalid StellarState environment: ${keys.join(", ")}`);
  }
  return result.data;
}

// Next.js inlines public values only when it sees explicit, static reads.
const configured = parseEnvironment({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_API_VERSION: process.env.NEXT_PUBLIC_API_VERSION,
  NEXT_PUBLIC_STELLAR_NETWORK: process.env.NEXT_PUBLIC_STELLAR_NETWORK,
  NEXT_PUBLIC_STELLAR_HORIZON_URL: process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL,
  NEXT_PUBLIC_PRICE_HORIZON_URL: process.env.NEXT_PUBLIC_PRICE_HORIZON_URL,
  NEXT_PUBLIC_ESCROW_CONTRACT_ID: process.env.NEXT_PUBLIC_ESCROW_CONTRACT_ID,
  NEXT_PUBLIC_TOKEN_CONTRACT_ID: process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ID,
  NEXT_PUBLIC_ENABLE_ANALYTICS: process.env.NEXT_PUBLIC_ENABLE_ANALYTICS,
  NEXT_PUBLIC_ENABLE_NOTIFICATIONS: process.env.NEXT_PUBLIC_ENABLE_NOTIFICATIONS,
  NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE,
  NEXT_PUBLIC_ENABLE_DEMO: process.env.NEXT_PUBLIC_ENABLE_DEMO,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_SENTRY_RELEASE: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
  VITE_SENTRY_DSN: process.env.VITE_SENTRY_DSN,
  VITE_SENTRY_RELEASE: process.env.VITE_SENTRY_RELEASE,
  NODE_ENV: process.env.NODE_ENV,
  npm_package_version: process.env.npm_package_version,
});

export const env: Readonly<Environment> = Object.freeze({
  ...configured,
  // The network and runtime mode can be supplied by synthetic tests.
  get NEXT_PUBLIC_STELLAR_NETWORK() {
    return network.parse(process.env.NEXT_PUBLIC_STELLAR_NETWORK || configured.NEXT_PUBLIC_STELLAR_NETWORK);
  },
  get NODE_ENV() {
    return schema.shape.NODE_ENV.parse(process.env.NODE_ENV || configured.NODE_ENV);
  },
});
