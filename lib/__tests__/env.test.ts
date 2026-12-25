import { StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { parseEnvironment } from "../env";

describe("typed environment configuration", () => {
  it("preserves defaults without external endpoints", () => {
    expect(parseEnvironment({})).toEqual({ NEXT_PUBLIC_STELLAR_NETWORK: "testnet", NODE_ENV: "development" });
  });

  it("accepts a same-origin API path, authentic contract ID and typed flags", () => {
    const contract = StrKey.encodeContract(Buffer.alloc(32, 1));
    expect(parseEnvironment({
      NEXT_PUBLIC_API_URL: "/api/v1",
      NEXT_PUBLIC_ESCROW_CONTRACT_ID: contract,
      NEXT_PUBLIC_ENABLE_ANALYTICS: "false",
      NEXT_PUBLIC_STELLAR_NETWORK: "mainnet",
    })).toEqual({
      NEXT_PUBLIC_API_URL: "/api/v1",
      NEXT_PUBLIC_ESCROW_CONTRACT_ID: contract,
      NEXT_PUBLIC_ENABLE_ANALYTICS: false,
      NEXT_PUBLIC_STELLAR_NETWORK: "mainnet",
      NODE_ENV: "development",
    });
  });

  it("fails on invalid schemes, network names or contract IDs without exposing values", () => {
    expect(() => parseEnvironment({
      NEXT_PUBLIC_API_URL: "//fixture.invalid",
      NEXT_PUBLIC_STELLAR_NETWORK: "wrong-network",
      NEXT_PUBLIC_TOKEN_CONTRACT_ID: "CPUBLICBUTINVALID",
    })).toThrow(/^Invalid StellarState environment: NEXT_PUBLIC_API_URL, NEXT_PUBLIC_STELLAR_NETWORK, NEXT_PUBLIC_TOKEN_CONTRACT_ID$/);
  });

  it("preserves a public monitoring DSN but rejects URL passwords", () => {
    const publicDsn = "https://public-key@fixture.invalid/1";
    expect(parseEnvironment({ NEXT_PUBLIC_SENTRY_DSN: publicDsn }).NEXT_PUBLIC_SENTRY_DSN).toBe(publicDsn);
    expect(() => parseEnvironment({ NEXT_PUBLIC_SENTRY_DSN: "https://user:password@fixture.invalid/1" }))
      .toThrow(/^Invalid StellarState environment: NEXT_PUBLIC_SENTRY_DSN$/);
  });

  it("rejects account addresses as contract IDs", () => {
    const account = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1));
    expect(() => parseEnvironment({ NEXT_PUBLIC_ESCROW_CONTRACT_ID: account }))
      .toThrow(/NEXT_PUBLIC_ESCROW_CONTRACT_ID/);
  });
});
