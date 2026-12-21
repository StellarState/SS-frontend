import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  useAgreement,
  CURRENT_TERMS_VERSION,
  STORAGE_KEY_AGREEMENTS,
  STORAGE_KEY_INVESTMENT_TERMS,
  hasAcceptedTermsVersion,
  getTermsContent,
  recordInvestmentTermsAcceptance,
} from "@/hooks/useAgreement";

describe("useAgreement Hook (Issue #760)", () => {
import { renderHook, act, waitFor } from "@testing-library/react";


const fetchMock = vi.fn();

vi.stubGlobal("fetch", fetchMock);

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => payload,
  } as Response;
}

describe("useAgreement Hook (Issue #820)", () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it("loads accepted agreements from the server", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          version: CURRENT_TERMS_VERSION,
          acceptedAt: "2026-12-01T00:00:00.000Z",
          termsTitle: "Terms",
          confirmationId: "AGR-SERVER-1",
        },
      ])
    );

    const { result } = renderHook(() => useAgreement());

    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/agreements/acceptances",
      expect.anything()
    );
    expect(result.current.hasAcceptedCurrentVersion).toBe(true);
    expect(result.current.isInvestingBlocked).toBe(false);
    expect(result.current.acceptedAgreements[0].confirmationId).toBe("AGR-SERVER-1");
  });

  it("blocks investing until the current version is accepted", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          version: "2.0.0",
          acceptedAt: "2026-01-01T00:00:00.000Z",
          termsTitle: "Old Terms",
          confirmationId: "AGR-OLD-1",
        },
      ])
    );

    const { result } = renderHook(() => useAgreement());

    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    expect(result.current.hasAcceptedCurrentVersion).toBe(false);
    expect(result.current.isInvestingBlocked).toBe(true);
    expect(result.current.investingBlockReason).toContain(CURRENT_TERMS_VERSION);
    expect(result.current.latestAcceptedVersion).toBe("2.0.0");
  });

  it("records acceptance using the confirmation id returned by the server", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        version: CURRENT_TERMS_VERSION,
        acceptedAt: "2026-12-19T00:00:00.000Z",
        termsTitle: "Terms",
        confirmationId: "AGR-SERVER-NEW",
      })
    );

    const { result } = renderHook(() => useAgreement());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    let record: any;
    await act(async () => {
      record = await result.current.acceptAgreement();
    });

    expect(record.confirmationId).toBe("AGR-SERVER-NEW");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/agreements/acceptances",
      expect.objectContaining({ method: "POST" })
    );
    expect(result.current.hasAcceptedCurrentVersion).toBe(true);
    expect(result.current.isInvestingBlocked).toBe(false);
  });

  it("re-prompts when the terms version changes and accepts the new version", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          version: "2.0.0",
          acceptedAt: "2026-01-01T00:00:00.000Z",
          termsTitle: "Old Terms",
          confirmationId: "AGR-OLD-1",
        },
      ])
    );
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        version: CURRENT_TERMS_VERSION,
        acceptedAt: "2026-12-19T00:00:00.000Z",
        termsTitle: "Terms",
        confirmationId: "AGR-NEW-1",
      })
    );

    const { result } = renderHook(() => useAgreement());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    expect(result.current.isInvestingBlocked).toBe(true);

    await act(async () => {
      await result.current.acceptAgreement(CURRENT_TERMS_VERSION);
    });

    expect(result.current.hasAcceptedCurrentVersion).toBe(true);
    expect(result.current.isInvestingBlocked).toBe(false);
    expect(result.current.acceptedAgreements.length).toBe(2);
    expect(result.current.acceptedAgreements[0].confirmationId).toBe("AGR-NEW-1");
  });

  it("does not mark acceptance when the request fails", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ message: "server error" }, false, 500)
    );

    const { result } = renderHook(() => useAgreement());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    await act(async () => {
      await expect(result.current.acceptAgreement()).rejects.toThrow();
    });

    expect(result.current.hasAcceptedCurrentVersion).toBe(false);
    expect(result.current.isInvestingBlocked).toBe(true);
    expect(result.current.acceptError).toBeTruthy();
    expect(result.current.acceptedAgreements).toEqual([]);
  });

  it("handles agreement copy download", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));

    const { result } = renderHook(() => useAgreement());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    const createObjectURL = vi.fn().mockReturnValue("blob:mock-url");
    const revokeObjectURL = vi.fn();
    window.URL.createObjectURL = createObjectURL;
    window.URL.revokeObjectURL = revokeObjectURL;

    act(() => {
      result.current.downloadAgreement(CURRENT_TERMS_VERSION);
    });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
  });

  it("requires the exact invoice governing terms version", () => {
    expect(hasAcceptedTermsVersion([
      {
        version: "2.1.0",
        acceptedAt: "2026-11-15T10:30:00.000Z",
        termsTitle: "Master Agreement",
        confirmationId: "AGR-1",
      },
    ], "2.2.0")).toBe(false);
    expect(getTermsContent("2.2.0")).toBeNull();
    expect(getTermsContent(CURRENT_TERMS_VERSION)?.version).toBe(CURRENT_TERMS_VERSION);
  });

  it("keeps accepted versions and links an investment transaction to its acceptance", () => {
    const { result } = renderHook(() => useAgreement());
    let accepted: ReturnType<typeof result.current.acceptAgreement>;
    act(() => {
      accepted = result.current.acceptAgreement();
      result.current.acceptAgreement("2.0.0");
    });

    const record = recordInvestmentTermsAcceptance({
      invoiceId: "inv-terms-1",
      version: CURRENT_TERMS_VERSION,
      transactionHash: "tx-terms-1",
    });
    expect(record?.confirmationId).toBe(accepted!.confirmationId);

    act(() => result.current.reload());
    expect(result.current.acceptedAgreements.map((item) => item.version)).toEqual([
      "2.0.0",
      CURRENT_TERMS_VERSION,
    ]);
    expect(result.current.investmentTermsHistory[0]).toMatchObject({
      invoiceId: "inv-terms-1",
      version: CURRENT_TERMS_VERSION,
      transactionHash: "tx-terms-1",
      confirmationId: accepted!.confirmationId,
    });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY_INVESTMENT_TERMS) || "[]")).toHaveLength(1);
  });
});
