// @vitest-environment node
import { Account, Keypair, Networks, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addInvestmentTrustline } from "../stellar/trustline";
import { getUsdcAsset } from "../stellar/usdc";

const horizon = vi.hoisted(() => ({ loadAccount: vi.fn(), submitTransaction: vi.fn() }));
vi.mock("@stellar/stellar-sdk", async (importOriginal) => {
  const sdk = await importOriginal<typeof import("@stellar/stellar-sdk")>();
  return { ...sdk, Horizon: { ...sdk.Horizon, Server: class {
    loadAccount = horizon.loadAccount;
    submitTransaction = horizon.submitTransaction;
  } } };
});

describe("Stellar SDK trustline transaction construction", () => {
  const address = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey();
  beforeEach(() => {
    horizon.loadAccount.mockReset();
    horizon.submitTransaction.mockReset();
    horizon.loadAccount.mockResolvedValue(new Account(address, "100"));
    horizon.submitTransaction.mockResolvedValue({ hash: "synthetic-hash" });
  });

  it("builds the expected testnet changeTrust operation without network access", async () => {
    const signTransaction = vi.fn<((xdr: string) => Promise<string>)>(async (xdr) => xdr);
    await expect(addInvestmentTrustline(address, "testnet", {
      signTransaction, horizonUrl: "https://fixture.invalid",
    })).resolves.toBe("synthetic-hash");
    const [xdr] = signTransaction.mock.calls[0];
    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET) as Transaction;
    expect(tx.sequence).toBe("101");
    expect(tx.operations).toHaveLength(1);
    const op = tx.operations[0];
    expect(op.type).toBe("changeTrust");
    if (op.type !== "changeTrust") throw new Error("Unexpected operation");
    expect(op.line).toMatchObject({ code: getUsdcAsset("testnet").assetCode, issuer: getUsdcAsset("testnet").assetIssuer });
    expect(horizon.loadAccount).toHaveBeenCalledWith(address);
  });

  it("does not submit when the signer refuses", async () => {
    await expect(addInvestmentTrustline(address, "testnet", {
      signTransaction: async () => null, horizonUrl: "https://fixture.invalid",
    })).rejects.toThrow("not signed");
    expect(horizon.submitTransaction).not.toHaveBeenCalled();
  });
});
