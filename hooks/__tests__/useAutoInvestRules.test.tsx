import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { autoInvestRulesQueryKey, useAutoInvestRules } from "../useAutoInvestRules";
import * as api from "@/lib/api/autoInvest";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  fetchAutoInvestRules: vi.fn(),
  fetchAutoInvestExecutedEvents: vi.fn(),
  createAutoInvestRule: vi.fn(),
  updateAutoInvestRule: vi.fn(),
  setAutoInvestRuleEnabled: vi.fn(),
  deleteAutoInvestRule: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), loading: vi.fn() },
}));

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function savedRule(
  overrides: Partial<api.SavedAutoInvestRule> = {},
): api.SavedAutoInvestRule {
  return {
    id: "rule-1",
    name: "High Yield Tech",
    category: "Technology",
    minYield: 8,
    maxFaceValue: 50000,
    riskTier: "Medium",
    maxPerInvoice: 10000,
    isEnabled: true,
    createdAt: "2026-10-01",
    ...overrides,
  };
}

const ruleInput: api.SavedAutoInvestRuleInput = {
  name: "Conservative Strategy",
  category: "Finance",
  minYield: 5,
  maxFaceValue: 100000,
  riskTier: "Low",
  maxPerInvoice: 5000,
  isEnabled: true,
};

describe("useAutoInvestRules (#823)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists saved rules from the API", async () => {
    vi.mocked(api.fetchAutoInvestRules).mockResolvedValue([savedRule()]);
    vi.mocked(api.fetchAutoInvestExecutedEvents).mockResolvedValue([]);

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useAutoInvestRules("GINV"), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.rules).toHaveLength(1));
    expect(api.fetchAutoInvestRules).toHaveBeenCalledWith("GINV");
    expect(result.current.rules[0].name).toBe("High Yield Tech");
  });

  it("shows the empty state for a new user with no rules", async () => {
    vi.mocked(api.fetchAutoInvestRules).mockResolvedValue([]);
    vi.mocked(api.fetchAutoInvestExecutedEvents).mockResolvedValue([]);

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useAutoInvestRules("GINV"), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.rules).toEqual([]);
    expect(result.current.isError).toBe(false);
  });

  it("creates a rule and optimistically appends it", async () => {
    // After creation the hook invalidates and refetches; the server then
    // returns the new rule, so the fetch mock must reflect that.
    let created: api.SavedAutoInvestRule | null = null;
    vi.mocked(api.fetchAutoInvestRules).mockImplementation(async () =>
      created ? [created] : [],
    );
    vi.mocked(api.fetchAutoInvestExecutedEvents).mockResolvedValue([]);
    const createSpy = vi.mocked(api.createAutoInvestRule)
      .mockImplementation(async (_wallet, rule) => {
        created = { ...rule, id: "rule-new", createdAt: "2026-12-01" };
        return created;
      });

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useAutoInvestRules("GINV"), {
      wrapper: createWrapper(queryClient),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.create.mutate(ruleInput);
    });

    await waitFor(() => expect(createSpy).toHaveBeenCalledWith("GINV", ruleInput));
    await waitFor(() =>
      expect(
        queryClient.getQueryData(autoInvestRulesQueryKey("GINV")),
      ).toEqual(expect.arrayContaining([expect.objectContaining({ id: "rule-new" })])),
    );
  });

  it("updates a rule through the mutation", async () => {
    vi.mocked(api.fetchAutoInvestRules).mockResolvedValue([savedRule()]);
    vi.mocked(api.fetchAutoInvestExecutedEvents).mockResolvedValue([]);
    const updateSpy = vi.mocked(api.updateAutoInvestRule)
      .mockResolvedValue(savedRule({ name: "Renamed" }));

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useAutoInvestRules("GINV"), {
      wrapper: createWrapper(queryClient),
    });
    await waitFor(() => expect(result.current.rules).toHaveLength(1));

    act(() => {
      result.current.update.mutate({
        id: "rule-1",
        rule: { ...ruleInput, name: "Renamed" },
      });
    });

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(
        "GINV",
        "rule-1",
        expect.objectContaining({ name: "Renamed" }),
      ),
    );
  });

  it("pauses a rule through the toggle mutation", async () => {
    vi.mocked(api.fetchAutoInvestRules).mockResolvedValue([
      savedRule({ isEnabled: true }),
    ]);
    vi.mocked(api.fetchAutoInvestExecutedEvents).mockResolvedValue([]);
    const toggleSpy = vi.mocked(api.setAutoInvestRuleEnabled)
      .mockResolvedValue(savedRule({ isEnabled: false }));

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useAutoInvestRules("GINV"), {
      wrapper: createWrapper(queryClient),
    });
    await waitFor(() => expect(result.current.rules).toHaveLength(1));

    act(() => {
      result.current.toggle.mutate({ id: "rule-1", isEnabled: false });
    });

    await waitFor(() =>
      expect(toggleSpy).toHaveBeenCalledWith("GINV", "rule-1", false),
    );
  });

  it("deletes a rule through the mutation", async () => {
    vi.mocked(api.fetchAutoInvestRules).mockResolvedValue([savedRule()]);
    vi.mocked(api.fetchAutoInvestExecutedEvents).mockResolvedValue([]);
    const deleteSpy = vi.mocked(api.deleteAutoInvestRule)
      .mockResolvedValue(undefined);

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useAutoInvestRules("GINV"), {
      wrapper: createWrapper(queryClient),
    });
    await waitFor(() => expect(result.current.rules).toHaveLength(1));

    act(() => {
      result.current.remove.mutate("rule-1");
    });

    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith("GINV", "rule-1"));
  });

  it("rolls back the optimistic delete when the API fails", async () => {
    vi.mocked(api.fetchAutoInvestRules).mockResolvedValue([savedRule()]);
    vi.mocked(api.fetchAutoInvestExecutedEvents).mockResolvedValue([]);
    vi.mocked(api.deleteAutoInvestRule).mockRejectedValue(
      new Error("Failed to delete auto-invest rule"),
    );

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useAutoInvestRules("GINV"), {
      wrapper: createWrapper(queryClient),
    });
    await waitFor(() => expect(result.current.rules).toHaveLength(1));

    act(() => {
      result.current.remove.mutate("rule-1");
    });

    await waitFor(() => expect(result.current.remove.isError).toBe(true));
    await waitFor(() =>
      expect(
        queryClient.getQueryData(autoInvestRulesQueryKey("GINV")),
      ).toEqual(expect.arrayContaining([expect.objectContaining({ id: "rule-1" })])),
    );
  });
});
