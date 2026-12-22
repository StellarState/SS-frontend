import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import WatchlistPage from "../page";
import * as invoicesApi from "@/lib/api/invoices";
import * as syndicateApi from "@/lib/api/syndicate";
import type { InvoiceDetail } from "@/lib/api/types";
import { makeInvoiceDetail, renderWithProviders } from "@/lib/testing";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), loading: vi.fn() },
}));

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/watchlist",
  useSearchParams: () => new URLSearchParams(),
}));

const walletState = vi.hoisted(() => ({
  address: "GADDRESSWATCHLIST" as string | null,
  isConnected: true,
}));

vi.mock("@/hooks/useStellarWallet", () => ({
  useStellarWallet: () => walletState,
}));

function renderPage() {
  return renderWithProviders(<WatchlistPage />);
}

beforeEach(() => {
  vi.restoreAllMocks();
  walletState.address = "GADDRESSWATCHLIST";
  walletState.isConnected = true;
});

describe("WatchlistPage (#474)", () => {
  it("renders the empty state with a marketplace CTA when nothing is watched", async () => {
    vi.spyOn(syndicateApi, "fetchWatchlistRegistry").mockResolvedValue({ items: [] });

    renderPage();

    expect(await screen.findByTestId("watchlist-empty-state")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Browse Marketplace/i }),
    ).toHaveAttribute("href", "/marketplace");
  });

  it("lists watched invoices as cards with state-change badges", async () => {
    vi.spyOn(syndicateApi, "fetchWatchlistRegistry").mockResolvedValue({
      items: [
        {
          invoice_id: "inv-1",
          added_at: new Date().toISOString(),
          last_seen_status: "open",
          last_state_change_at: new Date().toISOString(),
        },
      ],
    });
    vi.spyOn(invoicesApi, "fetchInvoiceDetail").mockResolvedValue(
      makeInvoiceDetail({ status: "funded", funded_at: new Date().toISOString() }),
    );

    renderPage();

    expect(await screen.findByTestId("invoice-card-inv-1")).toBeInTheDocument();
    const badge = screen.getByTestId("state-change-badge");
    expect(badge).toHaveAttribute("data-change-kind", "now_funded");
    expect(badge).toHaveTextContent("Now Funded");
  });

  it("prompts to connect a wallet when disconnected", async () => {
    walletState.address = null;
    walletState.isConnected = false;
    const fetchSpy = vi.spyOn(syndicateApi, "fetchWatchlistRegistry");

    renderPage();

    expect(
      await screen.findByTestId("watchlist-connect-wallet"),
    ).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
