"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  createSavingsGoal,
  deleteSavingsGoal as removeGoalFromList,
  pauseSavingsGoal as pauseGoalInList,
  resumeSavingsGoal as resumeGoalInList,
  updateSavingsGoal as updateGoalInList,
  type GoalAllocation,
  type SavingsGoal,
  type SavingsGoalInput,
} from "@/lib/savingsGoals";
import {
  deleteGoalAllocation,
  deleteSavingsGoal,
  fetchGoalAllocations,
  fetchSavingsGoals,
  patchSavingsGoal,
  pushGoalAllocation,
  pushSavingsGoal,
} from "@/lib/api/savingsGoals";
import { mergeByUpdatedAt, pendingPushes } from "@/lib/accountSync";
import { getRawStorageItem, setRawStorageItem } from "@/lib/storage";

/**
 * Investor savings goals (#662, #830).
 *
 * Goals and allocations follow the account. Browser storage is only an
 * offline cache: local entries are merged with the server list on load
 * (newest `updatedAt` wins), and anything not yet on the server is pushed
 * on the next successful sync so offline work is not lost.
 */

const GOALS_STORAGE_KEY = "ss_savings_goals";
const ALLOCATIONS_STORAGE_KEY = "ss_savings_goal_allocations";
const GOALS_DELETED_KEY = "ss_savings_goals_deleted";
const ALLOCATIONS_DELETED_KEY = "ss_savings_goal_allocations_deleted";

export interface SavingsGoalsState {
  goals: SavingsGoal[];
  allocations: GoalAllocation[];
}

export interface RecordAllocationInput {
  goalId: string;
  invoiceId: string;
  invoiceTitle?: string;
  amount: number;
  /** Defaults to true; pass false to log a commitment still awaiting confirmation. */
  confirmed?: boolean;
}

function readList<T extends { id: string; updatedAt?: string }>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = getRawStorageItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeState(state: SavingsGoalsState): void {
  if (typeof window === "undefined") return;
  try {
    setRawStorageItem(GOALS_STORAGE_KEY, JSON.stringify(state.goals));
    setRawStorageItem(
      ALLOCATIONS_STORAGE_KEY,
      JSON.stringify(state.allocations),
    );
  } catch {
    // localStorage unavailable (private mode, quota); state stays in memory.
  }
}

function readDeleted(key: string): string[] {
  try {
    const raw = getRawStorageItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeDeleted(key: string, ids: string[]): void {
  try {
    setRawStorageItem(key, JSON.stringify(ids));
  } catch {
    // Best effort.
  }
}

/** Backfills `updatedAt` on entries written before account sync existed. */
function normalizeAllocation(raw: GoalAllocation): GoalAllocation {
  return {
    ...raw,
    updatedAt:
      raw.updatedAt ||
      raw.confirmedAt ||
      new Date(0).toISOString(),
  };
}

async function syncState(): Promise<{ state: SavingsGoalsState; syncError: string | null }> {
  const local: SavingsGoalsState = {
    goals: readList<SavingsGoal>(GOALS_STORAGE_KEY),
    allocations: readList<GoalAllocation>(ALLOCATIONS_STORAGE_KEY).map(normalizeAllocation),
  };

  try {
    const [remoteGoals, remoteAllocations] = await Promise.all([
      fetchSavingsGoals(),
      fetchGoalAllocations(),
    ]);

    for (const goal of pendingPushes(remoteGoals, local.goals)) {
      try {
        const exists = remoteGoals.some((g) => g.id === goal.id);
        await (exists ? patchSavingsGoal(goal) : pushSavingsGoal(goal));
      } catch {
        // Cached copy is retried on the next sync.
      }
    }
    for (const allocation of pendingPushes(remoteAllocations, local.allocations)) {
      try {
        await pushGoalAllocation(allocation);
      } catch {
        // Cached copy is retried on the next sync.
      }
    }

    const deletedGoals = readDeleted(GOALS_DELETED_KEY);
    const stillDeletedGoals: string[] = [];
    for (const id of deletedGoals) {
      try {
        await deleteSavingsGoal(id);
      } catch {
        stillDeletedGoals.push(id);
      }
    }
    const deletedAllocations = readDeleted(ALLOCATIONS_DELETED_KEY);
    const stillDeletedAllocations: string[] = [];
    for (const id of deletedAllocations) {
      try {
        await deleteGoalAllocation(id);
      } catch {
        stillDeletedAllocations.push(id);
      }
    }

    const state: SavingsGoalsState = {
      goals: mergeByUpdatedAt(remoteGoals, local.goals).filter(
        (goal) => !deletedGoals.includes(goal.id),
      ),
      allocations: mergeByUpdatedAt(remoteAllocations, local.allocations).filter(
        (allocation) => !deletedAllocations.includes(allocation.id),
      ),
    };
    writeState(state);
    writeDeleted(GOALS_DELETED_KEY, stillDeletedGoals);
    writeDeleted(ALLOCATIONS_DELETED_KEY, stillDeletedAllocations);
    return { state, syncError: null };
  } catch {
    return {
      state: local,
      syncError: "Could not sync savings goals. Your changes are cached and will sync later.",
    };
  }
}

export function useSavingsGoals() {
  const [state, setState] = useState<SavingsGoalsState>(() => ({
    goals: readList<SavingsGoal>(GOALS_STORAGE_KEY),
    allocations: readList<GoalAllocation>(ALLOCATIONS_STORAGE_KEY).map(normalizeAllocation),
  }));
  const [syncError, setSyncError] = useState<string | null>(null);
  const current = useRef(state);
  current.current = state;

  useEffect(() => {
    let cancelled = false;
    void syncState().then(({ state: synced, syncError: error }) => {
      if (cancelled) return;
      setState(synced);
      setSyncError(error);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const commit = useCallback((next: SavingsGoalsState) => {
    setState(next);
    writeState(next);
  }, []);

  /** Mirrors a local change to the account; offline edits stay cached. */
  const pushGoal = useCallback((goal: SavingsGoal) => {
    void (async () => {
      try {
        await (current.current.goals.some((g) => g.id === goal.id)
          ? patchSavingsGoal(goal)
          : pushSavingsGoal(goal));
        setSyncError(null);
      } catch {
        setSyncError("Could not sync savings goals. Your changes are cached and will sync later.");
      }
    })();
  }, []);

  const pushAllocation = useCallback((allocation: GoalAllocation) => {
    void pushGoalAllocation(allocation).then(
      () => setSyncError(null),
      () =>
        setSyncError(
          "Could not sync savings goals. Your changes are cached and will sync later.",
        ),
    );
  }, []);

  const create = useCallback(
    (input: SavingsGoalInput) => {
      const goal = createSavingsGoal(input, Date.now());
      commit({ ...current.current, goals: [...current.current.goals, goal] });
      pushGoal(goal);
      toast.success(`Savings goal "${goal.name}" created.`);
      return goal;
    },
    [commit, pushGoal],
  );

  const update = useCallback(
    (id: string, patch: Partial<SavingsGoalInput>) => {
      const goals = updateGoalInList(current.current.goals, id, patch, Date.now());
      commit({ ...current.current, goals });
      const updated = goals.find((g) => g.id === id);
      if (updated) pushGoal(updated);
      toast.success("Savings goal updated.");
    },
    [commit, pushGoal],
  );

  const pause = useCallback(
    (id: string) => {
      const goals = pauseGoalInList(current.current.goals, id, Date.now());
      commit({ ...current.current, goals });
      const updated = goals.find((g) => g.id === id);
      if (updated) pushGoal(updated);
      toast.success("Savings goal paused.");
    },
    [commit, pushGoal],
  );

  const resume = useCallback(
    (id: string) => {
      const goals = resumeGoalInList(current.current.goals, id, Date.now());
      commit({ ...current.current, goals });
      const updated = goals.find((g) => g.id === id);
      if (updated) pushGoal(updated);
      toast.success("Savings goal resumed.");
    },
    [commit, pushGoal],
  );

  const remove = useCallback(
    (id: string) => {
      const allocationsForGoal = current.current.allocations.filter(
        (a) => a.goalId === id,
      );
      const next: SavingsGoalsState = {
        goals: removeGoalFromList(current.current.goals, id),
        allocations: current.current.allocations.filter(
          (allocation) => allocation.goalId !== id,
        ),
      };
      commit(next);
      writeDeleted(GOALS_DELETED_KEY, [...readDeleted(GOALS_DELETED_KEY), id]);
      writeDeleted(
        ALLOCATIONS_DELETED_KEY,
        [
          ...readDeleted(ALLOCATIONS_DELETED_KEY),
          ...allocationsForGoal.map((a) => a.id),
        ],
      );
      void deleteSavingsGoal(id).catch(() =>
        setSyncError("Could not sync savings goals. Your changes are cached and will sync later."),
      );
      for (const allocation of allocationsForGoal) {
        void deleteGoalAllocation(allocation.id).catch(() => undefined);
      }
      toast.success("Savings goal deleted.");
    },
    [commit],
  );

  const recordAllocation = useCallback(
    ({ goalId, invoiceId, invoiceTitle, amount, confirmed = true }: RecordAllocationInput) => {
      const timestamp = Date.now();
      const allocation: GoalAllocation = {
        id: `alloc-${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
        goalId,
        invoiceId,
        invoiceTitle,
        amount,
        status: confirmed ? "confirmed" : "pending",
        confirmedAt: confirmed ? new Date(timestamp).toISOString() : null,
        updatedAt: new Date(timestamp).toISOString(),
      };
      commit({
        ...current.current,
        allocations: [...current.current.allocations, allocation],
      });
      pushAllocation(allocation);
      toast.success(
        confirmed ? "Confirmed investment logged." : "Pending commitment logged.",
      );
      return allocation;
    },
    [commit, pushAllocation],
  );

  return {
    goals: state.goals,
    allocations: state.allocations,
    syncError,
    create,
    update,
    pause,
    resume,
    remove,
    recordAllocation,
  };
}
