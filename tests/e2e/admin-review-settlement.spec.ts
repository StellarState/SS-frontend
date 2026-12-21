import { test, expect } from "@playwright/test";
import {
  AdminInvoiceReviewHelper,
  AdminSettlementHelper,
  mockAdminApi,
  seedAdminAuthSession,
} from "./helpers/admin";

const PENDING_INVOICES = [
  {
    invoiceId: "inv-admin-1",
    sellerName: "Solaris Energy Ltd",
    faceValue: 15000,
    submittedAt: "2026-09-01T10:00:00.000Z",
    documentUrl: "/docs/inv-admin-1.pdf",
    status: "pending",
  },
  {
    invoiceId: "inv-admin-2",
    sellerName: "Orion Freight Co",
    faceValue: 8500,
    submittedAt: "2026-09-02T12:00:00.000Z",
    documentUrl: "/docs/inv-admin-2.pdf",
    status: "pending",
  },
];

const FUNDED_SETTLEMENTS = [
  {
    invoice_id: "inv-settle-1",
    title: "Port Logistics Receivable",
    face_value: 20000,
    seller: "GSELLER1234567890123456789012345678901234567890",
    proposal: null,
  },
  {
    invoice_id: "inv-settle-2",
    title: "Grid Battery Receivable",
    face_value: 12000,
    seller: "GSELLER9876543210987654321098765432109876543210",
    proposal: {
      id: "prop-2",
      amount: 12500,
      proposed_by: "GOTHERADMIN999999999999999999999999999999999",
      proposed_at: "2026-09-03T09:00:00.000Z",
    },
  },
];

test.describe("Admin review and settlement flows (issue #868)", () => {
  test("admin approves a pending invoice with confirmation", async ({ page }) => {
    const apiState = await mockAdminApi(page, { adminInvoices: PENDING_INVOICES });
    await seedAdminAuthSession(page, { role: "admin" });

    const review = new AdminInvoiceReviewHelper(page);
    await review.goto();

    await expect(page.getByTestId("invoice-row-inv-admin-1")).toBeVisible();
    await review.approveInvoice("inv-admin-1");

    await expect(page.getByTestId("invoice-row-inv-admin-1")).not.toBeVisible();
    expect(apiState.approvals).toEqual(["inv-admin-1"]);
  });

  test("admin rejects a pending invoice with a required reason", async ({ page }) => {
    const apiState = await mockAdminApi(page, { adminInvoices: PENDING_INVOICES });
    await seedAdminAuthSession(page, { role: "admin" });

    const review = new AdminInvoiceReviewHelper(page);
    await review.goto();

    // Confirm button stays disabled until a rejection reason is entered.
    await page.getByTestId("reject-btn-inv-admin-2").click();
    await expect(page.getByTestId("confirm-reject-btn-inv-admin-2")).toBeDisabled();

    await page
      .getByTestId("reject-reason-input-inv-admin-2")
      .fill("Missing signed debtor confirmation");
    await expect(page.getByTestId("confirm-reject-btn-inv-admin-2")).toBeEnabled();
    await page.getByTestId("confirm-reject-btn-inv-admin-2").click();

    await expect(page.getByTestId("confirm-action-modal")).toBeVisible();
    await page.getByTestId("confirm-action-btn").click();

    await expect(page.getByTestId("invoice-row-inv-admin-2")).not.toBeVisible();
    expect(apiState.rejections).toEqual([
      { invoiceId: "inv-admin-2", reason: "Missing signed debtor confirmation" },
    ]);
  });

  test("admin proposes and confirms settlement execution", async ({ page }) => {
    const apiState = await mockAdminApi(page, { settlements: FUNDED_SETTLEMENTS });
    await seedAdminAuthSession(page, { role: "admin" });

    const settlements = new AdminSettlementHelper(page);
    await settlements.goto();

    // Propose settlement on the first funded invoice
    await settlements.proposeSettlement("inv-settle-1", "20500");
    expect(apiState.proposedSettlements).toEqual([
      { invoiceId: "inv-settle-1", amount: 20500 },
    ]);

    // Approve & execute an existing proposal from a second admin
    await settlements.approveSettlement("inv-settle-2");
    expect(apiState.approvedSettlements).toEqual(["inv-settle-2"]);
    await expect(page.getByTestId("settlement-row-inv-settle-2")).not.toBeVisible();
  });

  test("non-admin user is denied access and sees no admin actions", async ({ page }) => {
    await mockAdminApi(page, {
      adminInvoices: PENDING_INVOICES,
      settlements: FUNDED_SETTLEMENTS,
    });
    await seedAdminAuthSession(page, { role: "investor" });

    await page.goto("/admin/invoices", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("unauthorized-card")).toBeVisible();
    await expect(page.getByText("Access Denied")).toBeVisible();
    await expect(page.getByTestId("admin-invoices-table")).not.toBeVisible();
    await expect(page.getByTestId("approve-btn-inv-admin-1")).not.toBeVisible();
    await expect(page.getByTestId("reject-btn-inv-admin-1")).not.toBeVisible();

    await page.goto("/admin", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("unauthorized-card")).toBeVisible();
    await expect(page.getByTestId("settlements-tab")).not.toBeVisible();
  });
});
