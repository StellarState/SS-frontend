import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deleteSavedView,
  fetchSavedViews,
  patchSavedView,
  pushSavedView,
} from "@/lib/api/savedViews";
import {
  deleteSavingsGoal,
  fetchGoalAllocations,
  fetchSavingsGoals,
  patchSavingsGoal,
  pushGoalAllocation,
  pushSavingsGoal,
} from "@/lib/api/savingsGoals";

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saved views API (#830)", () => {
  it("normalizes account views and keeps both timestamps", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          items: [
            {
              id: "v1",
              name: "Open A",
              params: "status=open",
              created_at: "2026-01-01T00:00:00Z",
              updated_at: "2026-02-01T00:00:00Z",
            },
          ],
        }),
      ),
    );

    const views = await fetchSavedViews();
    expect(views).toEqual([
      {
        id: "v1",
        name: "Open A",
        params: "status=open",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-02-01T00:00:00Z",
      },
    ]);
  });

  it("pushes and patches with the update timestamp", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { id: "v1", name: "A", params: "x=1", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-02T00:00:00Z" }))
      .mockResolvedValueOnce(respond(200, { id: "v1", name: "B", params: "x=1", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-03T00:00:00Z" }))
      .mockResolvedValueOnce(respond(204, undefined));
    vi.stubGlobal("fetch", fetchMock);

    const view = {
      id: "v1",
      name: "A",
      params: "x=1",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-02T00:00:00Z",
    };
    await pushSavedView(view);
    const patched = await patchSavedView({ ...view, name: "B", updatedAt: "2026-01-03T00:00:00Z" });
    expect(patched.name).toBe("B");
    await deleteSavedView("v1");

    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe("POST");
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe("PATCH");
    expect((fetchMock.mock.calls[2][1] as RequestInit).method).toBe("DELETE");
  });
});

describe("savings goals API (#830)", () => {
  it("normalizes goals and allocations", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        respond(200, {
          items: [
            {
              id: "g1",
              name: "Q1",
              target_amount: 1000,
              target_date: "2027-01-01",
              risk_tier: "A",
              currency: "USDC",
              state: "active",
              created_at: "2026-01-01T00:00:00Z",
              updated_at: "2026-01-02T00:00:00Z",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        respond(200, {
          items: [
            {
              id: "a1",
              goal_id: "g1",
              invoice_id: "inv-1",
              amount: 250,
              status: "confirmed",
              confirmed_at: "2026-01-03T00:00:00Z",
              updated_at: "2026-01-03T00:00:00Z",
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const goals = await fetchSavingsGoals();
    expect(goals[0]).toMatchObject({ id: "g1", targetAmount: 1000, riskTier: "A" });

    const allocations = await fetchGoalAllocations();
    expect(allocations[0]).toMatchObject({
      id: "a1",
      goalId: "g1",
      amount: 250,
      status: "confirmed",
    });
  });

  it("writes goals and allocations with updated_at for conflict resolution", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { id: "g1", name: "Q1", target_amount: 10, target_date: "2027-01-01", risk_tier: "A", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }))
      .mockResolvedValueOnce(respond(200, { id: "g1", name: "Q2", target_amount: 10, target_date: "2027-01-01", risk_tier: "A", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-02T00:00:00Z" }))
      .mockResolvedValueOnce(respond(200, { id: "a1", goal_id: "g1", invoice_id: "inv-1", amount: 5, status: "pending", confirmed_at: null, updated_at: "2026-01-02T00:00:00Z" }))
      .mockResolvedValueOnce(respond(204, undefined));
    vi.stubGlobal("fetch", fetchMock);

    const goal = {
      id: "g1",
      name: "Q1",
      targetAmount: 10,
      targetDate: "2027-01-01",
      riskTier: "A" as const,
      currency: "USDC",
      state: "active" as const,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    };
    await pushSavingsGoal(goal);
    await patchSavingsGoal({ ...goal, name: "Q2", updatedAt: "2026-01-02T00:00:00Z" });

    const allocation = await pushGoalAllocation({
      id: "a1",
      goalId: "g1",
      invoiceId: "inv-1",
      amount: 5,
      status: "pending",
      confirmedAt: null,
      updatedAt: "2026-01-02T00:00:00Z",
    });
    expect(allocation.goalId).toBe("g1");

    await deleteSavingsGoal("g1");
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe("POST");
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe("PATCH");
    expect((fetchMock.mock.calls[3][1] as RequestInit).method).toBe("DELETE");
  });
});
