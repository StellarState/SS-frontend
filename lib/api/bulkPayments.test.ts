import { afterEach, describe, expect, it, vi } from "vitest";
import { submitBulkPaymentWithWallet } from "@/lib/api/bulkPayments";
import type { BulkPaymentRow } from "@/lib/bulkPayment";

const row: BulkPaymentRow = {
  rowNumber: 2,
  invoiceId: "inv-101",
  debtorReference: "DEBTOR-A",
  amount: 500,
  scheduledDate: "2026-07-01",
  status: "pending",
};

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bulk payment submission (#816)", () => {
  it("prepares, wallet-signs, and resolves only after API confirmation", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { xdr: "unsigned-xdr" }))
      .mockResolvedValueOnce(respond(200, { tx_hash: "real-hash", status: "confirmed" }));
    vi.stubGlobal("fetch", fetchMock);
    const signTransaction = vi.fn().mockResolvedValue("signed-xdr");

    await expect(
      submitBulkPaymentWithWallet(row, {
        address: "GABC",
        wallet: "freighter",
        signTransaction,
      }),
    ).resolves.toEqual({ txHash: "real-hash" });
    expect(signTransaction).toHaveBeenCalledWith("unsigned-xdr");
    expect(fetchMock.mock.calls[1][0]).toContain("/seller/bulk-payments/submit");
  });

  it("throws when the wallet does not sign", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(respond(200, { xdr: "unsigned-xdr" })),
    );
    await expect(
      submitBulkPaymentWithWallet(row, {
        address: "GABC",
        wallet: "freighter",
        signTransaction: vi.fn().mockResolvedValue(null),
      }),
    ).rejects.toThrow("was not signed");
  });

  it("throws when the API does not confirm settlement", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(respond(200, { xdr: "unsigned-xdr" }))
        .mockResolvedValueOnce(respond(200, { tx_hash: "h", status: "pending" })),
    );
    await expect(
      submitBulkPaymentWithWallet(row, {
        address: "GABC",
        wallet: "freighter",
        signTransaction: vi.fn().mockResolvedValue("signed-xdr"),
      }),
    ).rejects.toThrow("not confirmed");
  });
});
