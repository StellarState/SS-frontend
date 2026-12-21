import type {
  AdminInvoicesResponse,
  AdminUsersResponse,
  ProtocolStatus,
} from "@/lib/api";
import { makeUser } from "@/lib/testing/factories";

export const mockAdminUsersResponse: AdminUsersResponse = {
  users: [
    makeUser({ role: "admin", suspended: false }),
    makeUser({ role: "seller", suspended: false }),
  ],
  has_more: false,
  next_cursor: null,
};

export const mockAdminInvoicesResponse: AdminInvoicesResponse = {
  invoices: [
    {
      invoiceId: "inv-100",
      sellerName: "Solar Farm Co",
      faceValue: 50_000,
      submittedAt: "2026-01-05T00:00:00.000Z",
      documentUrl: "ipfs://bafybeidoc",
      status: "pending",
    },
  ],
  has_more: false,
  next_cursor: null,
};

export const mockProtocolStatus: ProtocolStatus = {
  paused: false,
};
