import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { QueryClient } from "@tanstack/react-query";
import { invalidateTargets, invalidationTargets, queryKeys, rootKey } from "../queryKeys";

const ALICE = "GALICE";
const BOB = "GBOB";

function isPrefix(prefix: readonly unknown[], key: readonly unknown[]): boolean {
  return prefix.every((part, i) => JSON.stringify(part) === JSON.stringify(key[i]));
}

function staticKeys(node: unknown, path: string[] = []): Array<[string, readonly unknown[]]> {
  if (Array.isArray(node)) return [[path.join("."), node]];
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([k, v]) => staticKeys(v, [...path, k]));
  }
  return [];
}

function client() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
}

function seed(qc: QueryClient, keys: ReadonlyArray<readonly unknown[]>) {
  for (const key of keys) qc.setQueryData(key, { ok: true });
}

const invalidated = (qc: QueryClient, key: readonly unknown[]) =>
  qc.getQueryCache().find({ queryKey: key, exact: true })?.state.isInvalidated ?? false;

describe("lib/queryKeys", () => {
  describe("structure", () => {
    it("gives every static key a unique value", () => {
      const seen = new Map<string, string>();
      for (const [name, key] of staticKeys(queryKeys)) {
        const id = JSON.stringify(key);
        expect(seen.get(id), `${name} duplicates ${seen.get(id)}`).toBeUndefined();
        seen.set(id, name);
      }
    });

    it("nests detail keys under their domain prefix", () => {
      expect(isPrefix(queryKeys.invoice.all, queryKeys.invoice.detail("i1"))).toBe(true);
      expect(isPrefix(queryKeys.invoice.detail("i1"), queryKeys.invoice.syndicate("i1"))).toBe(true);
      expect(isPrefix(queryKeys.invoice.detail("i1"), queryKeys.invoice.cover("i1", ALICE))).toBe(true);
      expect(isPrefix(queryKeys.invoices.all, queryKeys.invoices.list({ q: "x" }))).toBe(true);
      expect(isPrefix(queryKeys.admin.all, queryKeys.admin.disputes("all", "all", "", ALICE))).toBe(true);
      expect(isPrefix(queryKeys.kyc.statusAll, queryKeys.kyc.status(ALICE))).toBe(true);
      expect(isPrefix(queryKeys.secondaryMarket.all, queryKeys.secondaryMarket.myListings)).toBe(true);
    });

    it("keeps keys identical to the arrays they replaced", () => {
      expect(queryKeys.invoice.detail("i1")).toEqual(["invoice", "i1"]);
      expect(queryKeys.invoice.exitPreview("i1", undefined)).toEqual(["invoice", "i1", "exit-preview", null]);
      expect(queryKeys.admin.suspiciousInvoices("all", "open")).toEqual(["admin", "suspicious-invoices", "all", "open"]);
      expect(queryKeys.issuer.reserveContributions("iss")).toEqual(["reserve-plan", "iss", "contributions"]);
      expect(queryKeys.wallet.transactions(ALICE, null)).toEqual(["wallet-transactions", ALICE, "all"]);
      expect(rootKey("portfolio")).toEqual(["portfolio"]);
    });
  });

  describe("user-scoped keys", () => {
    const scoped: Array<[string, (account: string | null) => readonly unknown[]]> = [
      ["portfolio", (a) => queryKeys.portfolio.byAccount(a)],
      ["sandbox portfolio", (a) => queryKeys.portfolio.sandbox(a)],
      ["dividends", (a) => queryKeys.investor.dividends(a)],
      ["payouts", (a) => queryKeys.investor.payouts(a)],
      ["activity", (a) => queryKeys.investor.activity(undefined, undefined, undefined, a)],
      ["portfolio summary", (a) => queryKeys.investor.portfolioSummary(a)],
      ["seller dashboard", (a) => queryKeys.issuer.sellerDashboard(a)],
      ["seller KYC", (a) => queryKeys.issuer.sellerKycStatus(a)],
      ["KYC status", (a) => queryKeys.kyc.status(a)],
      ["KYC tier", (a) => queryKeys.kyc.tier(a)],
      ["watchlist", (a) => queryKeys.investor.watchlist(a)],
      ["limit orders", (a) => queryKeys.limitOrders.byAccount(a)],
      ["wallet balances", (a) => queryKeys.wallet.balances(a, "testnet")],
      ["operator settlements", (a) => queryKeys.settlements.operator(a)],
    ];

    it.each(scoped)("%s keys include the account and differ per account", (_name, build) => {
      expect(build(ALICE)).toContain(ALICE);
      expect(build(ALICE)).not.toEqual(build(BOB));
      expect(build(null)).not.toContain(undefined);
    });
  });

  describe("invalidation", () => {
    it("investment refreshes the invoice, lists, portfolio, bonus and every debtor's headroom", () => {
      const qc = client();
      const affected = [
        queryKeys.invoice.detail("i1"),
        queryKeys.invoice.syndicate("i1"),
        queryKeys.invoice.fundingProgress("i1"),
        queryKeys.invoices.list({ status: "open" }),
        queryKeys.portfolio.byAccount(ALICE),
        queryKeys.investor.onboardingBonus(ALICE),
        queryKeys.debtorHeadroom("debtor-1"),
        queryKeys.debtorHeadroom("debtor-2"),
      ];
      const unaffected = [queryKeys.invoice.detail("i2"), queryKeys.platform.status, queryKeys.admin.auditLog];
      seed(qc, [...affected, ...unaffected]);

      invalidateTargets(qc, invalidationTargets.investment("i1"));

      for (const key of affected) expect(invalidated(qc, key), JSON.stringify(key)).toBe(true);
      for (const key of unaffected) expect(invalidated(qc, key), JSON.stringify(key)).toBe(false);
    });

    it("position transfer refreshes the invoice, portfolio and secondary market", () => {
      const qc = client();
      const affected = [
        queryKeys.invoice.detail("i1"),
        queryKeys.portfolio.byAccount(ALICE),
        queryKeys.secondaryMarket.listings,
        queryKeys.secondaryMarket.myListings,
      ];
      seed(qc, [...affected, queryKeys.invoices.all]);
      invalidateTargets(qc, invalidationTargets.positionTransfer("i1"));
      for (const key of affected) expect(invalidated(qc, key)).toBe(true);
      expect(invalidated(qc, queryKeys.invoices.all)).toBe(false);
    });

    it("settlement refreshes settlement queues for every operator and the issuer's earnings", () => {
      const qc = client();
      const affected = [
        queryKeys.invoice.detail("i1"),
        queryKeys.invoice.settleable("i1"),
        queryKeys.invoices.settleable,
        queryKeys.settlements.all,
        queryKeys.settlements.operator(ALICE),
        queryKeys.settlements.operator(BOB),
        queryKeys.issuer.earnings,
        queryKeys.portfolio.byAccount(ALICE),
      ];
      seed(qc, affected);
      invalidateTargets(qc, invalidationTargets.settlement("i1"));
      for (const key of affected) expect(invalidated(qc, key)).toBe(true);
    });

    it("exit and underwriting targets reach their views", () => {
      const qc = client();
      seed(qc, [
        queryKeys.invoice.cover("i1", ALICE),
        queryKeys.investor.underwriting(ALICE),
        queryKeys.secondaryMarket.listings,
      ]);
      invalidateTargets(qc, invalidationTargets.underwriting("i1"));
      expect(invalidated(qc, queryKeys.invoice.cover("i1", ALICE))).toBe(true);
      expect(invalidated(qc, queryKeys.investor.underwriting(ALICE))).toBe(true);

      invalidateTargets(qc, invalidationTargets.exit("i1"));
      expect(invalidated(qc, queryKeys.secondaryMarket.listings)).toBe(true);
    });

    it("domain prefixes invalidate every scoped variant", () => {
      const qc = client();
      seed(qc, [queryKeys.portfolio.byAccount(ALICE), queryKeys.portfolio.byAccount(BOB), queryKeys.kyc.status(ALICE)]);
      invalidateTargets(qc, [queryKeys.portfolio.all]);
      expect(invalidated(qc, queryKeys.portfolio.byAccount(ALICE))).toBe(true);
      expect(invalidated(qc, queryKeys.portfolio.byAccount(BOB))).toBe(true);
      expect(invalidated(qc, queryKeys.kyc.status(ALICE))).toBe(false);
    });
  });

  it("no hook declares an inline query key array", () => {
    const dir = join(__dirname, "../../hooks");
    const offenders = readdirSync(dir)
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /(queryKey|mutationKey)\s*:\s*\[/.test(readFileSync(join(dir, f), "utf8")));
    expect(offenders).toEqual([]);
  });
});
