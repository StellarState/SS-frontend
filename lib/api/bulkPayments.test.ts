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

describe("bulk payment duplicate submissions (#880)", () => {
  const wallet = {
    address: "GABC",
    wallet: "freighter" as const,
    signTransaction: vi.fn().mockResolvedValue("signed-xdr"),
  };

  function headerOf(call: unknown[]): string | undefined {
    const init = call[1] as { headers: Record<string, string> };
    return init.headers["Idempotency-Key"];
  }

  it("sends one prepare/submit sequence on rapid concurrent submissions, sharing one key", async () => {
    const rapidRow = { ...row, invoiceId: "inv-rapid" };
    let releasePrepare!: (v: unknown) => void;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise((r) => { releasePrepare = r; }),
      )
      .mockResolvedValueOnce(respond(200, { tx_hash: "h1", status: "confirmed" }));
    vi.stubGlobal("fetch", fetchMock);

    const first = submitBulkPaymentWithWallet(rapidRow, wallet);
    const second = submitBulkPaymentWithWallet(rapidRow, wallet);
    const third = submitBulkPaymentWithWallet(rapidRow, wallet);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    releasePrepare(respond(200, { xdr: "unsigned-xdr" }));

    await expect(first).resolves.toEqual({ txHash: "h1" });
    await expect(second).resolves.toEqual({ txHash: "h1" });
    await expect(third).resolves.toEqual({ txHash: "h1" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(headerOf(fetchMock.mock.calls[0])).toBeTruthy();
    expect(headerOf(fetchMock.mock.calls[1])).toBe(headerOf(fetchMock.mock.calls[0]));
  });

  it("reuses the key when a failed row is retried, and rotates it after success", async () => {
    const retryRow = { ...row, invoiceId: "inv-retry" };
    const fetchMock = vi
      .fn()
      // Attempt 1: prepare ok, submit fails.
      .mockResolvedValueOnce(respond(200, { xdr: "unsigned-xdr" }))
      .mockResolvedValueOnce(respond(500, { message: "boom" }))
      // Retry: succeeds.
      .mockResolvedValueOnce(respond(200, { xdr: "unsigned-xdr" }))
      .mockResolvedValueOnce(respond(200, { tx_hash: "h2", status: "confirmed" }))
      // New intent for the same row after success.
      .mockResolvedValueOnce(respond(200, { xdr: "unsigned-xdr" }))
      .mockResolvedValueOnce(respond(200, { tx_hash: "h3", status: "confirmed" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(submitBulkPaymentWithWallet(retryRow, wallet)).rejects.toThrow();
    await expect(submitBulkPaymentWithWallet(retryRow, wallet)).resolves.toEqual({ txHash: "h2" });
    await expect(submitBulkPaymentWithWallet(retryRow, wallet)).resolves.toEqual({ txHash: "h3" });

    const keys = fetchMock.mock.calls.map(headerOf);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).toBe(keys[0]);
    expect(keys[3]).toBe(keys[0]);
    expect(keys[4]).not.toBe(keys[0]);
    expect(keys[5]).toBe(keys[4]);
  });
});
