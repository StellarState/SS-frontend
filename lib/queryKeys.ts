/**
 * The single source of React Query keys (#852).
 *
 * Every query and mutation key in the app is built here, grouped by domain.
 * Keys are hierarchical: each domain's `all` key is a prefix of every key in
 * that domain, so `invalidateQueries({ queryKey: queryKeys.invoice.all })`
 * reaches every invoice view, while `queryKeys.invoice.detail(id)` reaches
 * just one invoice and all of its sub-resources.
 *
 * User-scoped keys take the account (wallet address) they belong to, so data
 * fetched for one account is never served to another.
 *
 * Do not write inline key arrays in hooks: add a factory here instead. The
 * `no-restricted-syntax` lint rule enforces this for `hooks/`.
 */

type Id = string | number | null | undefined;
type Account = string | null | undefined;
type Optional<T> = T | null | undefined;

/** Normalises an optional account to `null`, so keys stay stable. */
const acct = (account: Account): string | null => account ?? null;

export const queryKeys = {
  // ---------------------------------------------------------------------------
  // Marketplace and invoices (public data)
  // ---------------------------------------------------------------------------
  invoices: {
    all: ["invoices"] as const,
    list: (params: unknown) => ["invoices", params] as const,
    recommendedAll: ["recommended-invoices"] as const,
    recommended: (limit: number) => ["recommended-invoices", limit] as const,
    leaderboard: (metric: unknown) => ["invoice-leaderboard", metric] as const,
    settleable: ["settleable-invoices"] as const,
  },

  invoice: {
    all: ["invoice"] as const,
    detail: (invoiceId: Id) => ["invoice", invoiceId] as const,
    events: (invoiceId: Id) => ["invoice", invoiceId, "events"] as const,
    benchmark: (invoiceId: Id) => ["invoice", invoiceId, "benchmark"] as const,
    nav: (invoiceId: Id) => ["invoice", invoiceId, "nav"] as const,
    installments: (invoiceId: Id) => ["invoice", invoiceId, "installments"] as const,
    announcements: (invoiceId: Id) => ["invoice", invoiceId, "announcements"] as const,
    questions: (invoiceId: Id) => ["invoice", invoiceId, "questions"] as const,
    rating: (invoiceId: Id) => ["invoice", invoiceId, "rating"] as const,
    riskStatus: (invoiceId: Id) => ["invoice", invoiceId, "risk-status"] as const,
    syndicate: (invoiceId: Id) => ["invoice", invoiceId, "syndicate"] as const,
    coverAll: (invoiceId: Id) => ["invoice", invoiceId, "cover"] as const,
    cover: (invoiceId: Id, account?: Account) => ["invoice", invoiceId, "cover", acct(account)] as const,
    exitPreview: (invoiceId: Id, account: Account) =>
      ["invoice", invoiceId, "exit-preview", acct(account)] as const,
    fundingProgress: (invoiceId: Id) => ["invoice-funding-progress", invoiceId] as const,
    fundingDepth: (invoiceId: Id) => ["invoice-funding-depth", invoiceId] as const,
    fundingPace: (invoiceId: Id) => ["funding-pace", invoiceId] as const,
    demandMetrics: (invoiceId: Id) => ["invoice-demand-metrics", invoiceId] as const,
    eligibility: (invoiceId: Id) => ["invoice-eligibility", invoiceId] as const,
    orderBookAll: ["invoice-orderbook"] as const,
    orderBook: (invoiceId: Id) => ["invoice-orderbook", invoiceId] as const,
    priceHistoryAll: ["invoice-price-history"] as const,
    priceHistory: (invoiceId: Id, range: Id) => ["invoice-price-history", invoiceId, range] as const,
    protectionAll: ["invoice-protection"] as const,
    protection: (invoiceId: Id) => ["invoice-protection", invoiceId] as const,
    insurance: (invoiceId: Id) => ["invoice-insurance", invoiceId] as const,
    repaymentHistory: (invoiceId: Id) => ["repayment-history", invoiceId] as const,
    negotiatedOfferQuote: (invoiceId: Id) => ["negotiated-offer-quote", invoiceId] as const,
    debtorAck: (invoiceId: Id) => ["debtor-ack", invoiceId] as const,
    noteIndex: ["invoice-notes", "index"] as const,
    notes: (invoiceId: Id) => ["invoice-notes", invoiceId] as const,
    lateInterest: (invoiceId: Id) => ["invoice", invoiceId, "late-interest"] as const,
    rateAuction: (invoiceId: Id) => ["invoice", invoiceId, "rate-auction"] as const,
    collateralHealth: (invoiceId: Id) => ["collateral-health", invoiceId] as const,
    assignment: (invoiceId: Id) => ["invoice-assignment", invoiceId] as const,
    recourse: (invoiceId: Id) => ["recourse", invoiceId] as const,
    restructureVotes: (invoiceId: Id) => ["restructure-votes", invoiceId] as const,
    settleable: (invoiceId: Id) => ["settleable", invoiceId] as const,
  },

  secondaryMarket: {
    all: ["secondary-market"] as const,
    listings: ["secondary-market", "listings"] as const,
    filteredListings: (filters: unknown) => ["secondary-market", "listings", filters] as const,
    myListings: ["secondary-market", "my-listings"] as const,
    transferCheck: (listingId: Id) => ["secondary-market", "transfer-check", listingId] as const,
    negotiatedOffersAll: ["marketplace", "negotiated-offers"] as const,
    negotiatedOffers: (direction: unknown, status: unknown, account: Account) =>
      ["marketplace", "negotiated-offers", direction, status, acct(account)] as const,
  },

  limitOrders: {
    all: ["limit-orders"] as const,
    byAccount: (account: Account) => ["limit-orders", acct(account)] as const,
    history: (account: Account) => ["limit-orders", "history", acct(account)] as const,
  },

  pools: {
    all: ["pools"] as const,
    detail: (poolId: Id) => ["pools", poolId] as const,
    rateModel: (poolId: Id) => ["pool-rate-model", poolId] as const,
  },

  platform: {
    status: ["platform-status"] as const,
    protocolStatus: ["protocol-status"] as const,
    escapeStatus: ["protocol-escape-status"] as const,
    escapePositions: (account: Account) => ["protocol-escape-positions", acct(account)] as const,
    trustConfig: ["public-trust-config"] as const,
    activityAll: ["platform-activity"] as const,
    activity: (limit: number) => ["platform-activity", limit] as const,
    leaderboard: ["leaderboard"] as const,
    fxRate: (currency: Id) => ["fx-rate", currency] as const,
    announcementContent: (contentHash: Id) => ["announcement-content", contentHash] as const,
    feeTier: ["fee-tier"] as const,
  },

  issuers: {
    detail: (issuerId: Id) => ["issuer", issuerId] as const,
    reputation: (account: Account) => ["issuer-reputation", acct(account)] as const,
    tier: (account: Account) => ["issuer-tier", account ?? ""] as const,
  },

  creatorKeys: {
    all: ["creator-key"] as const,
    detail: (keyId: Id) => ["creator-key", keyId] as const,
    supply: (keyId: Id) => ["creator-key", keyId, "supply"] as const,
    proposals: (keyId: Id, status: "active" | "closed") => ["creator-key", keyId, "proposals", status] as const,
    revenue: (keyId: Id) => ["creator-key", keyId, "revenue"] as const,
    whitelistManager: (keyId: Id) => ["creator-key", keyId, "whitelist-manager"] as const,
    whitelist: (keyId: Id, account: Account) => ["creator-key", keyId, "whitelist", acct(account)] as const,
    subscriptionStatus: (keyId: Id, account: Id) => ["subscription-status", keyId, account] as const,
    apiUsage: (keyId: Id, from: Id, to: Id) => ["api-usage", keyId, from, to] as const,
  },

  // ---------------------------------------------------------------------------
  // Investor (user-scoped)
  // ---------------------------------------------------------------------------
  portfolio: {
    all: ["portfolio"] as const,
    sandboxAll: ["sandbox", "portfolio"] as const,
    byAccount: (account: Account) => ["portfolio", acct(account)] as const,
    sandbox: (account: Account) => ["sandbox", "portfolio", acct(account)] as const,
  },

  investor: {
    all: ["investor"] as const,
    dividendsAll: ["investor", "dividends"] as const,
    dividends: (account: Account) => ["investor", "dividends", acct(account)] as const,
    loyalty: (account: Account) => ["investor", acct(account), "loyalty"] as const,
    snapshots: (account: Optional<string>) => ["investor", "snapshots", acct(account)] as const,
    reputationAll: ["investor-reputation"] as const,
    reputation: (account: Account) => ["investor-reputation", acct(account)] as const,
    velocity: ["investor-velocity"] as const,
    expectedCashFlow: (range: unknown) => ["expected-cash-flow", range] as const,
    yieldVestingAll: ["yield-vesting"] as const,
    yieldVesting: (account: Account) => ["yield-vesting", acct(account)] as const,
    vestingAll: ["vesting-schedules"] as const,
    vesting: (account: Account, keyIds: string[] = []) =>
      ["vesting-schedules", account, keyIds] as const,
    interimPaymentsAll: ["interim-payments"] as const,
    interimPayments: (invoiceId: Id) => ["interim-payments", invoiceId] as const,
    autoInvestAll: ["auto-invest"] as const,
    autoInvestRuleAll: ["auto-invest", "rule"] as const,
    autoInvestRule: (account: Account) => ["auto-invest", "rule", acct(account)] as const,
    autoInvestRulesAll: ["auto-invest", "rules"] as const,
    autoInvestRules: (account: Account) => ["auto-invest", "rules", acct(account)] as const,
    autoInvestEventsAll: ["auto-invest", "events"] as const,
    autoInvestEvents: (account: Account) => ["auto-invest", "events", acct(account)] as const,
    autoInvestHistory: (account: Account) => ["auto-invest", "history", acct(account)] as const,
    watchlistInvoices: (account: Account, idsKey: Id) => ["watchlist-invoices", acct(account), idsKey] as const,
    loyaltyLedger: (account: Account) => ["loyalty", "ledger", acct(account)] as const,
    rolloverConfig: (account: Account) => ["rollover", "config", acct(account)] as const,
    rolloverEvents: (account: Account) => ["rollover", "events", acct(account)] as const,
    activity: (type: unknown, startDate: unknown, endDate: unknown, account: Account) =>
      ["activity", type, startDate, endDate, acct(account)] as const,
    portfolioSummary: (account: Account) => ["portfolio", "summary", acct(account)] as const,
    recentActivity: (limit: number, account: Account) => ["portfolio", "recent-activity", limit, acct(account)] as const,
    upcomingMaturities: (limit: number, account: Account) =>
      ["portfolio", "upcoming-maturities", limit, acct(account)] as const,
    poolSubscription: (poolId: Id, account: Account) => ["pool-subscription", poolId, acct(account)] as const,
    redemptionQueue: (poolId: Id, account: Account) => ["redemption-queue", poolId, account ?? "anonymous"] as const,
    watchlistAll: ["watchlist"] as const,
    watchlist: (account: Account) => ["watchlist", acct(account)] as const,
    payoutsAll: ["investor-payouts"] as const,
    payouts: (account: Account) => ["investor-payouts", acct(account)] as const,
    underwritingAll: ["underwriting-positions"] as const,
    underwriting: (account: Account) => ["underwriting-positions", acct(account)] as const,
    referralTierAll: ["referral", "tier"] as const,
    referralTier: (account: Account) => ["referral", "tier", acct(account)] as const,
    onboardingBonusAll: ["onboarding-bonus"] as const,
    onboardingBonus: (account: Account) => ["onboarding-bonus", acct(account)] as const,
  },

  wallet: {
    balances: (account: Account, network: unknown) => ["wallet-balances", acct(account), network] as const,
    usdcBalance: (account: Account, network: unknown) => ["usdc-balance", acct(account), network] as const,
    activity: (account: Id) => ["wallet-activity", account] as const,
    transactions: (account: Id, type: unknown) => ["wallet-transactions", account, type ?? "all"] as const,
    operators: (account: Account) => ["operators", acct(account)] as const,
  },

  // ---------------------------------------------------------------------------
  // Account, KYC and settings (user-scoped)
  // ---------------------------------------------------------------------------
  kyc: {
    all: ["kyc"] as const,
    statusAll: ["kyc", "status"] as const,
    status: (account: Account) => ["kyc", "status", acct(account)] as const,
    tierAll: ["kyc", "tier"] as const,
    tier: (account: Account) => ["kyc", "tier", acct(account)] as const,
    documents: ["kyc", "documents"] as const,
    accreditationAll: ["accreditation"] as const,
    accreditation: (account: Account) => ["accreditation", acct(account)] as const,
  },

  account: {
    profile: ["account-profile"] as const,
    sessions: ["account-sessions"] as const,
    emailVerification: (jwt: Optional<string>) => ["email-verification", jwt ?? null] as const,
    emailPreferences: ["email-notification-preferences"] as const,
    alertPreferences: (account: Account) => ["alert-preferences", acct(account)] as const,
    screeningStatus: (account: Account) => ["screening-status", account ?? "anonymous"] as const,
    notificationPreferences: ["notification-preferences"] as const,
    notifications: ["notifications"] as const,
    unreadNotifications: ["notifications", "unread-count"] as const,
    dataExport: ["data-export", "status"] as const,
    savedViews: ["saved-views"] as const,
    supportTickets: ["support-tickets"] as const,
    supportTicket: (id: Id) => ["support-ticket", id] as const,
    team: ["team-members"] as const,
    webhooks: ["webhooks"] as const,
    underwriterProfileAll: ["underwriter-profile"] as const,
    underwriterProfileFor: (address: Id) => ["underwriter-profile", address] as const,
    underwriterProfile: (address: Id, viewer?: Account) =>
      ["underwriter-profile", address, acct(viewer)] as const,
  },

  // ---------------------------------------------------------------------------
  // Issuer / seller (user-scoped)
  // ---------------------------------------------------------------------------
  issuer: {
    all: ["issuer"] as const,
    creditLine: ["issuer", "credit-line"] as const,
    nettingAgreements: ["issuer", "netting", "agreements"] as const,
    nettingInvoices: ["issuer", "netting", "invoices"] as const,
    partialSettlements: ["issuer", "partial-settlements"] as const,
    covenantBreaches: ["issuer", "covenant-breaches"] as const,
    collateralSummary: ["issuer-collateral-summary"] as const,
    earnings: ["issuer-earnings"] as const,
    reservePlan: (issuerId: Optional<string>) => ["reserve-plan", issuerId ?? null] as const,
    reserveObligations: (issuerId: Optional<string>) => ["reserve-plan", issuerId ?? null, "obligations"] as const,
    reserveContributions: (issuerId: Optional<string>) =>
      ["reserve-plan", issuerId ?? null, "contributions"] as const,
    sellerDashboardAll: ["seller-dashboard"] as const,
    sellerDashboard: (account: Account) => ["seller-dashboard", acct(account)] as const,
    sellerKycStatusAll: ["seller-kyc-status"] as const,
    sellerKycStatus: (account: Account) => ["seller-kyc-status", acct(account)] as const,
    sellerTaxProfile: ["seller-tax-profile"] as const,
    revenueStats: (start: number, end: number) => ["revenue-stats", start, end] as const,
    debtorConfirmation: (token: Id) => ["debtor-confirmation", token] as const,
  },

  settlements: {
    all: ["settlements"] as const,
    operatorAll: ["operator-settlements"] as const,
    operator: (account: Account) => ["operator-settlements", acct(account)] as const,
  },

  // ---------------------------------------------------------------------------
  // Admin
  // ---------------------------------------------------------------------------
  admin: {
    all: ["admin"] as const,
    usersAll: ["admin-users"] as const,
    users: (search: unknown) => ["admin-users", search] as const,
    riskWeights: (account: Account) => ["admin", "risk-weights", acct(account)] as const,
    discountRates: (account: Account) => ["admin", "discount-rates", acct(account)] as const,
    payoutAttemptsAll: ["admin", "payout-attempts"] as const,
    payoutAttempts: (status: unknown) => ["admin", "payout-attempts", status] as const,
    unmatchedPayments: ["admin", "unmatched-payments"] as const,
    suspiciousInvoicesAll: ["admin", "suspicious-invoices"] as const,
    suspiciousInvoices: (signalType: unknown, status: unknown) =>
      ["admin", "suspicious-invoices", signalType, status] as const,
    auditLog: ["admin", "audit-log"] as const,
    screeningAll: ["admin", "screening"] as const,
    screeningByStatus: (status: unknown) => ["admin", "screening", status] as const,
    screening: (status: unknown, account: Account) => ["admin", "screening", status, acct(account)] as const,
    disputesAll: ["admin", "disputes"] as const,
    disputes: (status: unknown, age: unknown, invoiceId: Id, account: Account) =>
      ["admin", "disputes", status, age, invoiceId, acct(account)] as const,
    settlements: ["admin", "settlements"] as const,
    pendingInvoices: ["admin", "pending-invoices"] as const,
    feeSchedule: ["admin", "fee-schedule"] as const,
    feeHistory: ["admin", "fee-history"] as const,
    vaultReconciliation: ["admin", "vaults", "reconciliation"] as const,
    timelockProposals: ["admin", "timelock", "proposals"] as const,
    keyControls: ["admin-key-controls"] as const,
    pendingTimelock: ["governance", "timelock", "pending"] as const,
  },

  // ---------------------------------------------------------------------------
  // Wave features (kept flat for existing callers)
  // ---------------------------------------------------------------------------
  campaigns: ["campaigns"] as const,
  withholding: ["withholding"] as const,
  debtorHeadroomAll: ["debtor-headroom"] as const,
  debtorHeadroom: (debtorId: Id) => ["debtor-headroom", debtorId] as const,
  settlementAllocation: (invoiceId: Id) => ["settlement-allocation", invoiceId] as const,
  attestations: (invoiceId: Id) => ["attestations", invoiceId] as const,
  debtorStatus: (debtorHash: Id) => ["debtor-status", debtorHash] as const,
  paymentInstructions: (token: Id) => ["payment-instructions", token] as const,
  invoiceTemplates: ["invoice-templates"] as const,
} as const;

/**
 * What each mutation must invalidate, so every view showing the changed data
 * refreshes. Mutation hooks pass these to `invalidateTargets` instead of
 * listing keys by hand. Keys are prefixes: `invoice.detail(id)` also covers
 * that invoice's events, cover, syndicate and other sub-resources.
 */
export const invalidationTargets = {
  /** Investing or topping up changes the invoice, every list, the portfolio,
   * the onboarding bonus and every debtor's headroom. */
  investment: (invoiceId: Id) =>
    [
      queryKeys.invoice.detail(invoiceId),
      queryKeys.invoice.fundingProgress(invoiceId),
      queryKeys.invoices.all,
      queryKeys.portfolio.all,
      queryKeys.investor.onboardingBonusAll,
      queryKeys.debtorHeadroomAll,
    ] as const,
  /** Selling or transferring a position changes ownership on the invoice, the
   * portfolio and the secondary market. */
  positionTransfer: (invoiceId: Id) =>
    [queryKeys.invoice.detail(invoiceId), queryKeys.portfolio.all, queryKeys.secondaryMarket.all] as const,
  /** An early exit returns capital: the invoice, lists, portfolio and market. */
  exit: (invoiceId: Id) =>
    [
      queryKeys.invoice.detail(invoiceId),
      queryKeys.invoices.all,
      queryKeys.portfolio.all,
      queryKeys.secondaryMarket.all,
    ] as const,
  /** A settlement changes the invoice, settlement lists, earnings and portfolio. */
  settlement: (invoiceId: Id) =>
    [
      queryKeys.invoice.detail(invoiceId),
      queryKeys.invoice.settleable(invoiceId),
      queryKeys.invoices.settleable,
      queryKeys.settlements.all,
      queryKeys.settlements.operatorAll,
      queryKeys.issuer.earnings,
      queryKeys.portfolio.all,
    ] as const,
  /** Underwriting changes cover on the invoice and the underwriter's positions. */
  underwriting: (invoiceId: Id) =>
    [queryKeys.invoice.coverAll(invoiceId), queryKeys.investor.underwritingAll] as const,
} as const;

/** Invalidates every key in `keys` (prefix match). */
export function invalidateTargets(
  queryClient: { invalidateQueries: (filters: { queryKey: readonly unknown[] }) => unknown },
  keys: ReadonlyArray<readonly unknown[]>,
): void {
  for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
}

/**
 * Narrows a key to its root segment, for callers (such as cross-tab sync) that
 * invalidate by domain name.
 */
export function rootKey(root: string): readonly [string] {
  return [root] as const;
}
