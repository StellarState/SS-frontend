import { expect, type Page } from "@playwright/test";

export interface MockAdminInvoice {
  invoiceId: string;
  sellerName: string;
  faceValue: number;
  submittedAt: string;
  documentUrl: string;
  status: string;
}

export interface MockSettlementProposal {
  id: string;
  amount: number;
  proposed_by: string;
  proposed_at: string;
}

export interface MockSettlementRow {
  invoice_id: string;
  title: string;
  face_value: number;
  seller: string;
  proposal: MockSettlementProposal | null;
}

export interface MockAdminApiState {
  /** Pending invoices returned by GET /admin/invoices. */
  adminInvoices?: MockAdminInvoice[];
  /** Funded invoices awaiting settlement returned by GET /admin/settlements. */
  settlements?: MockSettlementRow[];
  /** Recorded rejection reasons keyed by invoiceId. */
  rejections: Array<{ invoiceId: string; reason: string }>;
  /** Recorded approved invoice IDs. */
  approvals: string[];
  /** Recorded settlement proposals keyed by invoiceId. */
  proposedSettlements: Array<{ invoiceId: string; amount: number }>;
  /** Recorded approved/executed settlement invoice IDs. */
  approvedSettlements: string[];
}

/**
 * Builds an unsigned JWT string with the given role and a future expiration
 * timestamp so client-side `AuthContext` and `hasAdminRole` treat it as active.
 */
export function makeRoleJwt(role: "admin" | "investor", sub = "user-1"): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub,
      role,
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  ).toString("base64url");
  return `${header}.${payload}.test-signature`;
}

/**
 * Seeds `localStorage` with an authenticated StellarSettle session and wallet
 * before page navigation so no Freighter extension is needed.
 */
export async function seedAdminAuthSession(
  page: Page,
  options: { role?: "admin" | "investor"; address?: string } = {}
): Promise<void> {
  const role = options.role ?? "admin";
  const address =
    options.address ?? "GADMINWALLETADDRESS123456789012345678901234567890";
  const jwt = makeRoleJwt(role, address);

  await page.addInitScript(
    ({ token, walletAddress }) => {
      window.localStorage.setItem(
        "stellarsettle.auth-session",
        JSON.stringify({ jwt: token, address: walletAddress })
      );
      window.localStorage.setItem(
        "stellarsettle.wallet",
        JSON.stringify({
          wallet: "freighter",
          address: walletAddress,
          network: "testnet",
        })
      );
    },
    { token: jwt, walletAddress: address }
  );
}

/**
 * Installs stateful API route mocks for admin invoice review and settlement
 * endpoints so end-to-end tests run deterministically without a live backend.
 */
export async function mockAdminApi(
  page: Page,
  initial: {
    adminInvoices?: MockAdminInvoice[];
    settlements?: MockSettlementRow[];
  } = {}
): Promise<MockAdminApiState> {
  const state: MockAdminApiState = {
    adminInvoices: [...(initial.adminInvoices ?? [])],
    settlements: [...(initial.settlements ?? [])],
    rejections: [],
    approvals: [],
    proposedSettlements: [],
    approvedSettlements: [],
  };

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = request.url();
    const method = request.method();

    const approveInvoiceMatch = url.match(/\/admin\/invoices\/([^/]+)\/approve$/);
    if (method === "POST" && approveInvoiceMatch) {
      const invoiceId = approveInvoiceMatch[1];
      state.approvals.push(invoiceId);
      state.adminInvoices = (state.adminInvoices ?? []).filter(
        (inv) => inv.invoiceId !== invoiceId
      );
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    }

    const rejectInvoiceMatch = url.match(/\/admin\/invoices\/([^/]+)\/reject$/);
    if (method === "POST" && rejectInvoiceMatch) {
      const invoiceId = rejectInvoiceMatch[1];
      const body = request.postDataJSON() as { reason?: string } | null;
      state.rejections.push({ invoiceId, reason: body?.reason ?? "" });
      state.adminInvoices = (state.adminInvoices ?? []).filter(
        (inv) => inv.invoiceId !== invoiceId
      );
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    }

    const proposeSettlementMatch = url.match(
      /\/admin\/invoices\/([^/]+)\/settlement\/propose$/
    );
    if (method === "POST" && proposeSettlementMatch) {
      const invoiceId = proposeSettlementMatch[1];
      const body = request.postDataJSON() as { amount?: number } | null;
      const amount = Number(body?.amount ?? 0);
      state.proposedSettlements.push({ invoiceId, amount });
      state.settlements = (state.settlements ?? []).map((row) =>
        row.invoice_id === invoiceId
          ? {
              ...row,
              proposal: {
                id: `prop-${invoiceId}`,
                amount,
                proposed_by: "GOTHERADMIN999999999999999999999999999999999",
                proposed_at: new Date().toISOString(),
              },
            }
          : row
      );
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    }

    const approveSettlementMatch = url.match(
      /\/admin\/invoices\/([^/]+)\/settlement\/approve$/
    );
    if (method === "POST" && approveSettlementMatch) {
      const invoiceId = approveSettlementMatch[1];
      state.approvedSettlements.push(invoiceId);
      state.settlements = (state.settlements ?? []).filter(
        (row) => row.invoice_id !== invoiceId
      );
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    }

    if (method === "GET" && url.includes("/admin/settlements")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          invoices: state.settlements ?? [],
          has_more: false,
          next_cursor: null,
        }),
      });
    }

    if (method === "GET" && url.includes("/admin/invoices")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          invoices: state.adminInvoices ?? [],
          has_more: false,
          next_cursor: null,
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [],
        invoices: [],
        data: {},
        status: "operational",
      }),
    });
  });

  return state;
}

/**
 * Page helper encapsulating admin invoice review interactions on `/admin/invoices`.
 */
export class AdminInvoiceReviewHelper {
  constructor(private readonly page: Page) {}

  /** Navigates to `/admin/invoices` and waits for the review table to appear. */
  async goto(): Promise<void> {
    await this.page.goto("/admin/invoices", { waitUntil: "domcontentloaded" });
    await expect(this.page.getByTestId("admin-invoices-table")).toBeVisible();
  }

  /** Clicks Approve on an invoice row and confirms in the modal. */
  async approveInvoice(invoiceId: string): Promise<void> {
    await this.page.getByTestId(`approve-btn-${invoiceId}`).click();
    await expect(this.page.getByTestId("confirm-action-modal")).toBeVisible();
    await this.page.getByTestId("confirm-action-btn").click();
  }

  /** Opens Reject for an invoice, enters a reason, and confirms in the modal. */
  async rejectInvoice(invoiceId: string, reason: string): Promise<void> {
    await this.page.getByTestId(`reject-btn-${invoiceId}`).click();
    await this.page.getByTestId(`reject-reason-input-${invoiceId}`).fill(reason);
    await this.page.getByTestId(`confirm-reject-btn-${invoiceId}`).click();
    await expect(this.page.getByTestId("confirm-action-modal")).toBeVisible();
    await this.page.getByTestId("confirm-action-btn").click();
  }
}

/**
 * Page helper encapsulating admin settlement interactions on `/admin` (Settlements tab).
 */
export class AdminSettlementHelper {
  constructor(private readonly page: Page) {}

  /** Navigates to `/admin` and opens the Settlements tab. */
  async goto(): Promise<void> {
    await this.page.goto("/admin", { waitUntil: "domcontentloaded" });
    await this.page.getByTestId("settlements-tab").click();
    await expect(this.page.getByTestId("admin-settlements-container")).toBeVisible();
  }

  /** Proposes a repayment amount for a funded invoice. */
  async proposeSettlement(invoiceId: string, amount: string): Promise<void> {
    await this.page.getByTestId(`propose-settlement-${invoiceId}`).click();
    await this.page.getByLabel("Repayment amount").fill(amount);
    await this.page.getByRole("button", { name: "Submit Proposal" }).click();
  }

  /** Approves and executes a pending settlement proposal. */
  async approveSettlement(invoiceId: string): Promise<void> {
    await this.page.getByTestId(`approve-settlement-${invoiceId}`).click();
    await expect(this.page.getByTestId("settlement-executed-banner")).toBeVisible();
  }
}
