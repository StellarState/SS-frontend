/**
 * Account-backed investor savings goals (#830).
 *
 *   GET    /me/savings-goals                -> { items: goal[] }
 *   POST   /me/savings-goals                { goal }
 *   PATCH  /me/savings-goals/:id            { goal }
 *   DELETE /me/savings-goals/:id
 *   GET    /me/savings-goal-allocations      -> { items: allocation[] }
 *   POST   /me/savings-goal-allocations      { allocation }
 *   DELETE /me/savings-goal-allocations/:id
 *
 * Goals and their allocations follow the account; browser storage is only an
 * offline cache. `updatedAt` drives conflict resolution so the most recent
 * edit wins, and unsynced local entries are pushed on the next successful load.
 */

import type { GoalAllocation, SavingsGoal } from "@/lib/savingsGoals";
import { apiClient } from "./shared";

const GOALS_PATH = "/me/savings-goals";
const ALLOCATIONS_PATH = "/me/savings-goal-allocations";

function toGoal(raw: unknown): SavingsGoal {
  const value = (raw ?? {}) as Record<string, unknown>;
  const createdAt =
    typeof value.createdAt === "string"
      ? value.createdAt
      : typeof value.created_at === "string"
        ? value.created_at
        : new Date(0).toISOString();
  return {
    id: String(value.id ?? ""),
    name: typeof value.name === "string" ? value.name : "",
    targetAmount: Number(value.targetAmount ?? value.target_amount ?? 0),
    targetDate:
      typeof value.targetDate === "string"
        ? value.targetDate
        : typeof value.target_date === "string"
          ? value.target_date
          : "",
    riskTier: (value.riskTier ?? value.risk_tier ?? "A") as SavingsGoal["riskTier"],
    currency: typeof value.currency === "string" ? value.currency : "USDC",
    state: (value.state === "paused" ? "paused" : "active") as SavingsGoal["state"],
    createdAt,
    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : typeof value.updated_at === "string"
          ? value.updated_at
          : createdAt,
  };
}

function toAllocation(raw: unknown): GoalAllocation {
  const value = (raw ?? {}) as Record<string, unknown>;
  return {
    id: String(value.id ?? ""),
    goalId: String(value.goalId ?? value.goal_id ?? ""),
    invoiceId: String(value.invoiceId ?? value.invoice_id ?? ""),
    invoiceTitle:
      typeof value.invoiceTitle === "string"
        ? value.invoiceTitle
        : typeof value.invoice_title === "string"
          ? value.invoice_title
          : undefined,
    amount: Number(value.amount ?? 0),
    status: value.status === "pending" ? "pending" : "confirmed",
    confirmedAt:
      typeof value.confirmedAt === "string"
        ? value.confirmedAt
        : typeof value.confirmed_at === "string"
          ? value.confirmed_at
          : null,
    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : typeof value.updated_at === "string"
          ? value.updated_at
          : new Date(0).toISOString(),
  };
}

function goalWire(goal: SavingsGoal): Record<string, unknown> {
  return {
    id: goal.id,
    name: goal.name,
    target_amount: goal.targetAmount,
    target_date: goal.targetDate,
    risk_tier: goal.riskTier,
    currency: goal.currency,
    state: goal.state,
    created_at: goal.createdAt,
    updated_at: goal.updatedAt,
  };
}

function allocationWire(allocation: GoalAllocation): Record<string, unknown> {
  return {
    id: allocation.id,
    goal_id: allocation.goalId,
    invoice_id: allocation.invoiceId,
    invoice_title: allocation.invoiceTitle,
    amount: allocation.amount,
    status: allocation.status,
    confirmed_at: allocation.confirmedAt,
    updated_at: allocation.updatedAt,
  };
}

export async function fetchSavingsGoals(
  signal?: AbortSignal,
): Promise<SavingsGoal[]> {
  const payload = await apiClient.get<{ items?: unknown[] }>(GOALS_PATH, {
    credentials: "include",
    cache: "no-store",
    signal,
  });
  return Array.isArray(payload.items) ? payload.items.map(toGoal) : [];
}

export async function pushSavingsGoal(goal: SavingsGoal): Promise<SavingsGoal> {
  const payload = await apiClient.post<unknown>(GOALS_PATH, goalWire(goal), {
    credentials: "include",
  });
  return toGoal(payload);
}

export async function patchSavingsGoal(goal: SavingsGoal): Promise<SavingsGoal> {
  const payload = await apiClient.patch<unknown>(
    `${GOALS_PATH}/${encodeURIComponent(goal.id)}`,
    goalWire(goal),
    { credentials: "include" },
  );
  return toGoal(payload);
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  await apiClient.delete<void>(`${GOALS_PATH}/${encodeURIComponent(id)}`, {
    credentials: "include",
    parseAs: "void",
  });
}

export async function fetchGoalAllocations(
  signal?: AbortSignal,
): Promise<GoalAllocation[]> {
  const payload = await apiClient.get<{ items?: unknown[] }>(ALLOCATIONS_PATH, {
    credentials: "include",
    cache: "no-store",
    signal,
  });
  return Array.isArray(payload.items) ? payload.items.map(toAllocation) : [];
}

export async function pushGoalAllocation(
  allocation: GoalAllocation,
): Promise<GoalAllocation> {
  const payload = await apiClient.post<unknown>(
    ALLOCATIONS_PATH,
    allocationWire(allocation),
    { credentials: "include" },
  );
  return toAllocation(payload);
}

export async function deleteGoalAllocation(id: string): Promise<void> {
  await apiClient.delete<void>(`${ALLOCATIONS_PATH}/${encodeURIComponent(id)}`, {
    credentials: "include",
    parseAs: "void",
  });
}
