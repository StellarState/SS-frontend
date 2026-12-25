import { describe, it, expect, beforeEach, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useGovernanceDelegations } from "@/hooks/useGovernanceDelegations";

const fetchMock = vi.fn();
const signMock = vi.fn();

vi.stubGlobal("fetch", fetchMock);
vi.mock("@/lib/auth", () => ({
  signChallengeWithTimeout: (...args: unknown[]) => signMock(...args),
}));

const ADDR_ME = "GCKX6ZIFGPDAUBC7S67YP2AQQVXN2EPHSZ7JAAPIKVWZHWLP6Y2XULT2";
const ADDR_DELEGATE = "GDS63336SMAQPGXTGEYM4DIG7Q6UGS67ZAWFSBBS3WQZA2IUU5D4HYTK";

const SERVER_DELEGATION = {
  id: "del-server-1",
  keyId: "k-1",
  delegatorAddress: ADDR_ME,
  delegateAddress: ADDR_DELEGATE,
  scope: "all",
  votingWeight: 5,
  createdAt: "2026-12-19T10:00:00Z",
  expiresAt: "2027-01-18T10:00:00Z",
  status: "active",
};

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => payload } as Response;
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

describe("useGovernanceDelegations (Issue #822)", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    signMock.mockReset();
    signMock.mockResolvedValue("signed-xdr");
  });

  it("loads delegations from the server", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([SERVER_DELEGATION]));

    const { result } = renderHook(() => useGovernanceDelegations("k-1"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.delegations).toHaveLength(1);
    expect(result.current.delegations[0].id).toBe("del-server-1");
  });

  it("submits a delegation with a wallet signature and uses the server id", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ challengeXdr: "challenge-xdr" })
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(SERVER_DELEGATION));

    const { result } = renderHook(() => useGovernanceDelegations("k-1"), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let created: any;
    await act(async () => {
      created = await result.current.createDelegation({
        keyId: "k-1",
        delegatorAddress: ADDR_ME,
        delegateAddress: ADDR_DELEGATE,
        scope: "all",
        votingWeight: 5,
        expiresAt: "2027-01-18T10:00:00Z",
      });
    });

    expect(signMock).toHaveBeenCalledWith("challenge-xdr");
    expect(created.id).toBe("del-server-1");
    await waitFor(() => expect(result.current.delegations).toHaveLength(1));
  });

  it("does not mark a delegation active when submission fails", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ challengeXdr: "challenge-xdr" })
    );
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "nope" }, false, 500));

    const { result } = renderHook(() => useGovernanceDelegations("k-1"), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await expect(
        result.current.createDelegation({
          keyId: "k-1",
          delegatorAddress: ADDR_ME,
          delegateAddress: ADDR_DELEGATE,
          scope: "all",
          votingWeight: 5,
          expiresAt: "2027-01-18T10:00:00Z",
        })
      ).rejects.toThrow();
    });

    expect(result.current.delegations).toHaveLength(0);
  });

  it("revokes a delegation on the server", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([SERVER_DELEGATION]));
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ challengeXdr: "challenge-xdr" })
    );
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ ...SERVER_DELEGATION, status: "revoked", revokedAt: "2026-12-19T11:00:00Z" })
    );

    const { result } = renderHook(() => useGovernanceDelegations("k-1"), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.revoke("del-server-1", ADDR_ME);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/governance/delegations/del-server-1/revoke",
      expect.objectContaining({ method: "POST" })
    );
    await waitFor(() => expect(result.current.delegations[0].status).toBe("revoked"));
  });

  it("keeps the delegation active when revocation fails", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([SERVER_DELEGATION]));
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ challengeXdr: "challenge-xdr" })
    );
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "nope" }, false, 500));

    const { result } = renderHook(() => useGovernanceDelegations("k-1"), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await expect(result.current.revoke("del-server-1", ADDR_ME)).rejects.toThrow();
    });

    expect(result.current.delegations[0].status).toBe("active");
    await waitFor(() => expect(result.current.error).toBeTruthy());
  });
});
