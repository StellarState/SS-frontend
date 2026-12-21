import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import ConnectWalletPage from "../page";
import { createAuthDouble, renderWithProviders } from "@/lib/testing";

const mockReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn(), prefetch: vi.fn() }),
}));

const authState = vi.hoisted(() => ({
  current: null as ReturnType<typeof createAuthDouble> | null,
}));

vi.mock("@/context/AuthContext", async () => {
  const actual = await vi.importActual<typeof import("@/context/AuthContext")>(
    "@/context/AuthContext",
  );
  return {
    ...actual,
    useAuth: () => authState.current!,
  };
});

describe("ConnectWalletPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.current = createAuthDouble({ jwt: null, address: null });
  });

  it("renders Connect Wallet button and triggers loginWithWallet on click", () => {
    renderWithProviders(<ConnectWalletPage />, { withAuth: false });

    const btn = screen.getByRole("button", { name: /connect wallet/i });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(authState.current?.loginWithWallet).toHaveBeenCalledTimes(1);
  });

  it("shows restoring state while initializing", () => {
    authState.current = createAuthDouble({
      jwt: null,
      address: null,
      isInitializing: true,
    });
    renderWithProviders(<ConnectWalletPage />, { withAuth: false });

    const btn = screen.getByRole("button", { name: /restoring session/i });
    expect(btn).toBeDisabled();
  });

  it("shows verifying state while connecting", () => {
    authState.current = createAuthDouble({
      jwt: null,
      address: null,
      isConnecting: true,
    });
    renderWithProviders(<ConnectWalletPage />, { withAuth: false });

    const btn = screen.getByRole("button", { name: /verify wallet/i });
    expect(btn).toBeDisabled();
  });

  it("redirects to /marketplace when already authenticated", () => {
    authState.current = createAuthDouble({ jwt: "valid-jwt" });
    renderWithProviders(<ConnectWalletPage />, { withAuth: false });

    expect(mockReplace).toHaveBeenCalledWith("/marketplace");
    expect(screen.getByRole("button", { name: /wallet connected/i })).toBeDisabled();
  });
});
