"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createAutoInvestRule,
  deleteAutoInvestRule,
  fetchAutoInvestExecutedEvents,
  fetchAutoInvestRules,
  setAutoInvestRuleEnabled,
  updateAutoInvestRule,
  type AutoInvestExecutedEvent,
  type SavedAutoInvestRule,
  type SavedAutoInvestRuleInput,
} from "@/lib/api/autoInvest";
import { queryKeys } from "@/lib/queryKeys";

export const AUTO_INVEST_RULES_QUERY_KEY = queryKeys.investor.autoInvestRulesAll;

export function autoInvestRulesQueryKey(address: string | null) {
  return queryKeys.investor.autoInvestRules(address);
}

export function autoInvestHistoryQueryKey(address: string | null) {
  return queryKeys.investor.autoInvestHistory(address);
}

export function useAutoInvestRules(address: string | null | undefined) {
  const queryClient = useQueryClient();
  const rulesKey = autoInvestRulesQueryKey(address ?? null);
  const historyKey = autoInvestHistoryQueryKey(address ?? null);

  const rulesQuery = useQuery({
    queryKey: rulesKey,
    queryFn: () => fetchAutoInvestRules(address as string),
    enabled: Boolean(address),
    staleTime: 30 * 1000,
  });

  const historyQuery = useQuery<AutoInvestExecutedEvent[]>({
    queryKey: historyKey,
    queryFn: () => fetchAutoInvestExecutedEvents(address as string),
    enabled: Boolean(address),
    staleTime: 30 * 1000,
  });

  const rollback = (
    context: { previous?: SavedAutoInvestRule[] } | undefined,
  ) => {
    if (context?.previous) {
      queryClient.setQueryData(rulesKey, context.previous);
    } else {
      void queryClient.invalidateQueries({ queryKey: rulesKey });
    }
  };

  const onMutateSnapshot = async () => {
    await queryClient.cancelQueries({ queryKey: rulesKey });
    const previous = queryClient.getQueryData<SavedAutoInvestRule[]>(rulesKey);
    return { previous };
  };

  const createMutation = useMutation({
    mutationFn: (rule: SavedAutoInvestRuleInput) => {
      if (!address) throw new Error("Connect a wallet to manage auto-invest rules");
      return createAutoInvestRule(address, rule);
    },
    onMutate: async (rule) => {
      const context = await onMutateSnapshot();
      const optimistic: SavedAutoInvestRule = {
        ...rule,
        id: `optimistic-${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      queryClient.setQueryData<SavedAutoInvestRule[]>(rulesKey, (old) => [
        ...(old ?? []),
        optimistic,
      ]);
      return context;
    },
    onError: (_err, _rule, context) => {
      rollback(context);
      toast.error("Couldn't create the auto-invest rule. Please try again.");
    },
    onSuccess: () => toast.success("Auto-invest rule created"),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: rulesKey }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, rule }: { id: string; rule: SavedAutoInvestRuleInput }) => {
      if (!address) throw new Error("Connect a wallet to manage auto-invest rules");
      return updateAutoInvestRule(address, id, rule);
    },
    onMutate: async ({ id, rule }) => {
      const context = await onMutateSnapshot();
      queryClient.setQueryData<SavedAutoInvestRule[]>(rulesKey, (old) =>
        (old ?? []).map((r) => (r.id === id ? { ...r, ...rule, id } : r)),
      );
      return context;
    },
    onError: (_err, _vars, context) => {
      rollback(context);
      toast.error("Couldn't update the auto-invest rule. Please try again.");
    },
    onSuccess: () => toast.success("Auto-invest rule updated"),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: rulesKey }),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) => {
      if (!address) throw new Error("Connect a wallet to manage auto-invest rules");
      return setAutoInvestRuleEnabled(address, id, isEnabled);
    },
    onMutate: async ({ id, isEnabled }) => {
      const context = await onMutateSnapshot();
      queryClient.setQueryData<SavedAutoInvestRule[]>(rulesKey, (old) =>
        (old ?? []).map((r) => (r.id === id ? { ...r, isEnabled } : r)),
      );
      return context;
    },
    onError: (_err, _vars, context) => {
      rollback(context);
      toast.error("Couldn't change the rule status. Please try again.");
    },
    onSuccess: (_data, { isEnabled }) =>
      toast.success(isEnabled ? "Rule enabled" : "Rule paused"),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: rulesKey }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => {
      if (!address) throw new Error("Connect a wallet to manage auto-invest rules");
      return deleteAutoInvestRule(address, id);
    },
    onMutate: async (id) => {
      const context = await onMutateSnapshot();
      queryClient.setQueryData<SavedAutoInvestRule[]>(rulesKey, (old) =>
        (old ?? []).filter((r) => r.id !== id),
      );
      return context;
    },
    onError: (_err, _id, context) => {
      rollback(context);
      toast.error("Couldn't delete the auto-invest rule. Please try again.");
    },
    onSuccess: () => toast.success("Auto-invest rule deleted"),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: rulesKey }),
  });

  return {
    rules: rulesQuery.data ?? [],
    history: historyQuery.data ?? [],
    isLoading: rulesQuery.isLoading || historyQuery.isLoading,
    isError: rulesQuery.isError,
    create: createMutation,
    update: updateMutation,
    toggle: toggleMutation,
    remove: deleteMutation,
  };
}
