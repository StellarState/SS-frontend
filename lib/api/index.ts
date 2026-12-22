/**
 * Barrel re-export for domain-specific API modules under lib/api (#790).
 * Prefer importing directly from the specific domain module (e.g. `@/lib/api/invoices`).
 */

export * from "./account";
export * from "./admin";
export * from "./adminUsers";
export * from "./autoInvest";
export * from "./creatorKeys";
export * from "./creatorKeysExtra";
export * from "./creatorKeysGovernance";
export * from "./dividends";
export * from "./errors";
export * from "./exit";
export * from "./fees";
export * from "./investments";
export * from "./invoiceMetrics";
export * from "./invoices";
export * from "./issuer";
export * from "./kyc";
export * from "./marketplace";
export * from "./notifications";
export * from "./pools";
export * from "./protocol";
export * from "./restructure";
export * from "./syndicate";
export * from "./types";
export * from "./wallet";
