import type { AccountProfile } from "@/lib/api/account";
import type { AdminUserRow, AdminUserRowExtended } from "@/lib/api/adminUsers";
import type { Invoice, InvoiceDetail } from "@/lib/api/types";
import type { InvestmentPosition } from "@/lib/portfolio";

let sequence = 0;

function nextId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

/** Reset the factory sequence counter (useful for deterministic snapshots). */
export function resetFactorySequence(): void {
  sequence = 0;
}

/** Build a valid typed `Invoice` for tests and mock fixtures. */
export function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  const id = overrides.id ?? nextId("inv");
  return {
    id,
    title: "Solar Farm Receivable",
    seller: "GISSUERADDRESS1234567890123456789012345678901234567890",
    amount: 50_000,
    raised: 12_500,
    investor_count: 4,
    status: "open",
    due_date: "2030-01-15T00:00:00.000Z",
    yield_percentage: 8.5,
    min_investment: 500,
    invoice_number: `INV-2026-${id.toUpperCase()}`,
    created_at: "2026-01-01T00:00:00.000Z",
    has_more: false,
    next_cursor: null,
    ...overrides,
  };
}

/** Build a valid typed `InvoiceDetail` for tests and mock fixtures. */
export function makeInvoiceDetail(
  overrides: Partial<InvoiceDetail> = {},
): InvoiceDetail {
  const base = makeInvoice(overrides);
  return {
    ...base,
    description: "Receivable backed by a commercial solar offtake agreement.",
    document_url: "ipfs://bafybeidoc",
    investors: [],
    ...overrides,
  };
}

/** Build a valid typed `InvestmentPosition` for tests and mock fixtures. */
export function makeInvestment(
  overrides: Partial<InvestmentPosition> = {},
): InvestmentPosition {
  const invoiceId = overrides.invoice_id ?? nextId("inv");
  return {
    invoice_id: invoiceId,
    invoice_title: "Solar Farm Receivable",
    committed_amount: 1_000,
    status: "active",
    due_date: "2030-01-15T00:00:00.000Z",
    share_percent: 2,
    quantity: 1_000,
    listed_quantity: 0,
    ...overrides,
  };
}

/** Build a valid typed `AdminUserRow` for tests and mock fixtures. */
export function makeUser(overrides: Partial<AdminUserRow> = {}): AdminUserRow {
  const suffix = nextId("user").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return {
    wallet: `GUSER${suffix.padEnd(51, "A")}`.slice(0, 56),
    role: "user",
    suspended: false,
    joined_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

/** Build a valid typed `AdminUserRowExtended` for admin user management tests. */
export function makeExtendedUser(
  overrides: Partial<AdminUserRowExtended> = {},
): AdminUserRowExtended {
  const base = makeUser(overrides);
  return {
    ...base,
    email: `${base.wallet.slice(0, 8).toLowerCase()}@example.com`,
    kyc_status: "approved",
    kyc_submitted_at: "2026-01-02T00:00:00.000Z",
    accreditation_tier: "accredited",
    flagged: false,
    ...overrides,
  };
}

/** Build a valid typed `AccountProfile` for account settings tests. */
export function makeAccountProfile(
  overrides: Partial<AccountProfile> = {},
): AccountProfile {
  return {
    display_name: "Test Investor",
    avatar_url: null,
    preferred_currency: "XLM",
    timezone: "UTC",
    ...overrides,
  };
}
