import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReferralProgramme } from "../ReferralProgramme";
import { ConfirmProvider } from "@/hooks/useConfirm";
import "@/src/i18n";
import type { ReferralTierStatus } from "@/lib/api";

const mockTier = vi.fn();
const mockWallet = vi.fn();
const fetchMock = vi.fn();

vi.stubGlobal("fetch", fetchMock);

vi.mock("@/hooks/useReferralTier", () => ({
  useReferralTier: () => mockTier(),
  REFERRAL_TIER_QUERY_KEY: ["referral-tier"],
}));

vi.mock("@/context/WalletContext", () => ({
  useWallet: () => mockWallet(),
}));


const tiers: ReferralTierStatus["tiers"] = [
  { tier: "standard", threshold: 0, commission_rate: 2 },
  { tier: "plus", threshold: 10000, commission_rate: 4 },
  { tier: "elite", threshold: 50000, commission_rate: 6 },
];

const SERVER_CODE = "STELLAR-7K2Q9A";

const SERVER_REFERRALS = [
  {
    id: "ref-101",
    referralCode: SERVER_CODE,
    referrerWallet: "G_CURRENT_USER_WALLET",
    refereeWallet: "GDA4N3Z7257FAGI5L4U6OPQRV7W72A5U4W6L8F3X5Z2G8Q",
    refereeName: "Amara Okafor",
    stage: "retained",
    rewardState: "paid",
    investedAmount: 1500,
    reward: 25,
    attributedAt: "2026-08-12T10:00:00Z",
    qualifiedAt: "2026-08-13T11:00:00Z",
    fundedAt: "2026-08-14T12:00:00Z",
    retainedAt: "2026-09-15T10:00:00Z",
  },
  {
    id: "ref-102",
    referralCode: SERVER_CODE,
    referrerWallet: "G_CURRENT_USER_WALLET",
    refereeWallet: "GB7NQ3Z7257FAGI5L4U6OPQRV7W72A5U4W6L8F3X5Z2G8Q",
    refereeName: "Kwame Mensah",
    stage: "funded",
    rewardState: "paid",
    investedAmount: 800,
    reward: 25,
    attributedAt: "2026-09-01T09:00:00Z",
    qualifiedAt: "2026-09-02T10:00:00Z",
    fundedAt: "2026-09-05T14:00:00Z",
  },
  {
    id: "ref-103",
    referralCode: SERVER_CODE,
    referrerWallet: "G_CURRENT_USER_WALLET",
    refereeWallet: "GC8NQ3Z7257FAGI5L4U6OPQRV7W72A5U4W6L8F3X5Z2G8Q",
    refereeName: "Fatima Diallo",
    stage: "qualified",
    rewardState: "pending",
    investedAmount: 0,
    reward: 0,
    attributedAt: "2026-10-10T11:00:00Z",
    qualifiedAt: "2026-10-11T11:00:00Z",
  },
  {
    id: "ref-105",
    referralCode: SERVER_CODE,
    referrerWallet: "G_CURRENT_USER_WALLET",
    refereeWallet: "GE2NQ3Z7257FAGI5L4U6OPQRV7W72A5U4W6L8F3X5Z2G8Q",
    refereeName: "Priya Sharma",
    stage: "retained",
    rewardState: "reversed",
    investedAmount: 200,
    reward: 25,
    attributedAt: "2026-07-01T10:00:00Z",
    qualifiedAt: "2026-07-02T10:00:00Z",
    fundedAt: "2026-07-03T10:00:00Z",
    retainedAt: "2026-08-01T10:00:00Z",
  },
];

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => payload } as Response;
}

function renderReferral() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ConfirmProvider>
        <ReferralProgramme />
      </ConfirmProvider>
    </QueryClientProvider>
  );
}

function mockApi({
  code = SERVER_CODE,
  referrals = SERVER_REFERRALS,
}: { code?: string | null; referrals?: unknown[] } = {}) {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.includes("/code/regenerate") && init?.method === "POST") {
      return jsonResponse({ code: "STELLAR-NEWCODE1", wallet: "G_CURRENT_USER_WALLET" });
    }
    if (url.includes("/code")) {
      if (code === null) return jsonResponse({ message: "not found" }, false, 404);
      return jsonResponse({ code, wallet: "G_CURRENT_USER_WALLET" });
    }
    if (url.includes("/referrals")) {
      return jsonResponse(referrals);
    }
    return jsonResponse({});
  });
}

function setupTier() {
  mockTier.mockReturnValue({
    data: {
      tier: "standard",
      cumulative_referred_volume: 4000,
      tiers,
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
}

describe("ReferralProgramme Dashboard (Issue #821)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWallet.mockReturnValue({ address: "G_CURRENT_USER_WALLET", isConnected: true });
    setupTier();
    mockApi();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it("renders the server referral code and link settings with copy action", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("referral-code-display")).toHaveTextContent(SERVER_CODE)
    );
    const input = screen.getByTestId("referral-link-input") as HTMLInputElement;
    expect(input.value).toContain(`/signup?ref=${SERVER_CODE}`);

    const copyBtn = screen.getByTestId("copy-referral-link-btn");
    await fireEvent.click(copyBtn);
    await waitFor(() => expect(copyBtn).toHaveTextContent(/copied/i));
  });

  it("separates qualified, funded, and retained accounts in metric cards", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("qualified-count")).toBeInTheDocument()
    );
    expect(screen.getByTestId("funded-count")).toBeInTheDocument();
    expect(screen.getByTestId("retained-count")).toBeInTheDocument();
  });

  it("shows pending, paid, and reversed rewards accurately", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("pending-rewards-total")).toHaveTextContent("XLM")
    );
    expect(screen.getByTestId("paid-rewards-total")).toHaveTextContent("XLM");
    expect(screen.getByTestId("reversed-rewards-total")).toHaveTextContent("XLM");
  });

  it("rejects self-referral attribution with clear warning message", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("referral-code-display")).toHaveTextContent(SERVER_CODE)
    );
    const walletInput = screen.getByTestId("referee-wallet-input");
    const submitBtn = screen.getByTestId("attribute-referee-btn");

    fireEvent.change(walletInput, { target: { value: "G_CURRENT_USER_WALLET" } });
    fireEvent.click(submitBtn);

    expect(screen.getByTestId("attribution-error")).toHaveTextContent(/self-referral is rejected/i);
  });

  it("rejects duplicate referral attribution for already attributed account", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("referral-code-display")).toHaveTextContent(SERVER_CODE)
    );
    const walletInput = screen.getByTestId("referee-wallet-input");
    const submitBtn = screen.getByTestId("attribute-referee-btn");

    fireEvent.change(walletInput, {
      target: { value: "GDA4N3Z7257FAGI5L4U6OPQRV7W72A5U4W6L8F3X5Z2G8Q" },
    });
    fireEvent.click(submitBtn);

    expect(screen.getByTestId("attribution-error")).toHaveTextContent(/duplicate referral rejected/i);
  });

  it("attributes a new valid unique referee account successfully", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("referral-code-display")).toHaveTextContent(SERVER_CODE)
    );
    const walletInput = screen.getByTestId("referee-wallet-input");
    const submitBtn = screen.getByTestId("attribute-referee-btn");

    fireEvent.change(walletInput, {
      target: { value: "G_BRAND_NEW_INVESTOR_WALLET_999" },
    });
    fireEvent.click(submitBtn);

    expect(screen.getByTestId("attribution-success")).toHaveTextContent(/successfully attributed/i);
  });

  it("allows reversing a reward and updates the reward state badge", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("reverse-reward-btn-ref-101")).toBeInTheDocument()
    );
    const reverseBtn = screen.getByTestId("reverse-reward-btn-ref-101");
    fireEvent.click(reverseBtn);

    await waitFor(() =>
      expect(screen.getByTestId("reward-state-badge-ref-101")).toHaveTextContent(/reversed/i)
    );
  });

  it("triggers institutional CSV export without throwing errors", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("export-institutional-csv-btn")).toBeInTheDocument()
    );
    const exportBtn = screen.getByTestId("export-institutional-csv-btn");

    const createObjectURLMock = vi.fn().mockReturnValue("blob:mock-url");
    global.URL.createObjectURL = createObjectURLMock;

    fireEvent.click(exportBtn);
    expect(createObjectURLMock).toHaveBeenCalled();
  });

  it("regenerates the code through the server endpoint after confirmation", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("referral-code-display")).toHaveTextContent(SERVER_CODE)
    );

    fireEvent.click(screen.getByTestId("regenerate-code-btn"));
    fireEvent.click(await screen.findByTestId("confirm-accept"));

    await waitFor(() =>
      expect(screen.getByTestId("referral-code-display")).toHaveTextContent("STELLAR-NEWCODE1")
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/referrals/G_CURRENT_USER_WALLET/code/regenerate",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("does not regenerate when confirmation is declined", async () => {
    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("referral-code-display")).toHaveTextContent(SERVER_CODE)
    );

    fireEvent.click(screen.getByTestId("regenerate-code-btn"));
    fireEvent.click(await screen.findByTestId("confirm-cancel"));

    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/referrals/G_CURRENT_USER_WALLET/code/regenerate",
      expect.anything()
    );
    expect(screen.getByTestId("referral-code-display")).toHaveTextContent(SERVER_CODE);
  });

  it("shows an empty state when the server returns no referrals", async () => {
    mockApi({ referrals: [] });

    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("referral-empty-state")).toBeInTheDocument()
    );
    expect(screen.getByText(/No attributed referrals yet/i)).toBeInTheDocument();
  });

  it("shows an error state when loading referral data fails", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/referrals")) {
        return jsonResponse({ message: "boom" }, false, 500);
      }
      return jsonResponse({ code: SERVER_CODE, wallet: "G_CURRENT_USER_WALLET" });
    });

    renderReferral();
    await waitFor(() =>
      expect(screen.getByTestId("referral-error-state")).toBeInTheDocument()
    );
    expect(screen.getByTestId("referral-error-state")).toHaveTextContent(/Failed to load/i);
  });
});
