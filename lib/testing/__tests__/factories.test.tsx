import { describe, it, expect, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import {
  createAuthDouble,
  createWalletDouble,
  makeAccountProfile,
  makeExtendedUser,
  makeInvestment,
  makeInvoice,
  makeInvoiceDetail,
  makeUser,
  renderWithProviders,
  resetFactorySequence,
} from "../index";

describe("lib/testing factories & doubles", () => {
  beforeEach(() => {
    resetFactorySequence();
  });

  it("creates typed invoices and invoice details with unique default ids", () => {
    const first = makeInvoice();
    const second = makeInvoiceDetail({ status: "funded" });

    expect(first.id).toBe("inv-1");
    expect(second.id).toBe("inv-2");
    expect(second.status).toBe("funded");
    expect(second.document_url).toBeTruthy();
  });

  it("creates typed investments and users", () => {
    const investment = makeInvestment({ committed_amount: 2500 });
    const user = makeUser({ role: "admin" });
    const extUser = makeExtendedUser({ kyc_status: "pending" });
    const profile = makeAccountProfile({ preferred_currency: "USD" });

    expect(investment.committed_amount).toBe(2500);
    expect(user.role).toBe("admin");
    expect(extUser.kyc_status).toBe("pending");
    expect(profile.preferred_currency).toBe("USD");
  });

  it("creates wallet and auth test doubles with spy methods", async () => {
    const wallet = createWalletDouble();
    const disconnected = createWalletDouble({ isConnected: false });
    const auth = createAuthDouble();

    expect(wallet.isConnected).toBe(true);
    expect(wallet.truncatedAddress).toContain("...");
    expect(await wallet.connect("freighter")).toBe(true);

    expect(disconnected.isConnected).toBe(false);
    expect(disconnected.address).toBeNull();

    expect(auth.jwt).toBe("test-jwt-token");
    await auth.loginWithWallet();
    expect(auth.loginWithWallet).toHaveBeenCalledTimes(1);
  });

  it("renders components wrapped in all providers via renderWithProviders", () => {
    const { queryClient } = renderWithProviders(
      <div data-testid="provider-child">ready</div>,
    );

    expect(screen.getByTestId("provider-child")).toHaveTextContent("ready");
    expect(queryClient).toBeDefined();
  });
});
