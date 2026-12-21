/**
 * Public API barrel for all domain-specific API clients under `lib/api`.
 *
 * New endpoints belong in the appropriate domain module under `lib/api/`
 * (never defined directly here). See `lib/api/README.md` for the convention.
 */

export * from "./shared";
export * from "./validation";
export * from "./account";
export * from "./admin";
export * from "./investments";
export * from "./invoices";
export * from "./issuers";
export * from "./keys";
export * from "./kyc";
export * from "./notifications";
export * from "./payouts";
export * from "./pools";
export * from "./protocol";
export * from "./resale";
