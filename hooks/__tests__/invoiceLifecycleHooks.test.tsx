import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useInvoiceQuestions,
  useAskQuestionMutation,
  questionsQueryKey,
} from "@/hooks/useInvoiceQuestions";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

describe("Invoice lifecycle hooks (#898)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("loads paginated questions on success and skips fetch when invoiceId is empty", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        questions: [{ id: "q1", invoiceId: "inv-1", authorId: "u1", text: "Terms?", createdAt: "2026-01-01" }],
        nextCursor: null,
        hasMore: false,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper: EmptyWrapper } = createWrapper();
    const { result: disabledRes } = renderHook(() => useInvoiceQuestions(""), {
      wrapper: EmptyWrapper,
    });
    expect(disabledRes.current.fetchStatus).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useInvoiceQuestions("inv-1"), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.pages[0].questions).toHaveLength(1);
  });

  it("handles fetch failure and invalidates questions query on ask mutation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }),
    );
    const { Wrapper } = createWrapper();
    const { result: errRes } = renderHook(() => useInvoiceQuestions("inv-err"), {
      wrapper: Wrapper,
    });
    await waitFor(() => expect(errRes.current.isError).toBe(true));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ id: "q2", text: "New question" }),
      }),
    );
    const { Wrapper: MutWrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result: mutRes } = renderHook(() => useAskQuestionMutation("inv-1"), {
      wrapper: MutWrapper,
    });

    await act(async () => {
      await mutRes.current.mutateAsync({ text: "New question" } as never);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: questionsQueryKey("inv-1"),
    });
  });
});
