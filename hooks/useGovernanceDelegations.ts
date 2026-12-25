"use client";

import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchGovernanceDelegations,
  requestDelegationChallenge,
  revokeGovernanceDelegation,
  submitGovernanceDelegation,
  type SubmitDelegationInput,
} from "@/lib/api/governanceDelegation";
import { signChallengeWithTimeout } from "@/lib/auth";
import type { GovernanceDelegation } from "@/lib/governanceDelegation";

export function useGovernanceDelegations(keyId: string, jwt?: string | null) {
  const queryClient = useQueryClient();
  const queryKey = ["governance-delegations", keyId, jwt ?? null];

  const query = useQuery<GovernanceDelegation[]>({
    queryKey,
    enabled: true,
    queryFn: async () => {
      if (!keyId) return [];
      return fetchGovernanceDelegations(keyId, jwt ?? undefined);
    },
  });

  const signPayload = useCallback(async (address: string): Promise<string> => {
    const { challengeXdr } = await requestDelegationChallenge(address);
    return signChallengeWithTimeout(challengeXdr);
  }, []);

  const createMutation = useMutation({
    mutationFn: async (input: SubmitDelegationInput) => {
      const signedXdr = await signPayload(input.delegatorAddress);
      return submitGovernanceDelegation(input, signedXdr, jwt ?? undefined);
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async ({
      delegationId,
      delegatorAddress,
    }: {
      delegationId: string;
      delegatorAddress: string;
    }) => {
      const signedXdr = await signPayload(delegatorAddress);
      return revokeGovernanceDelegation(delegationId, signedXdr, jwt ?? undefined);
    },
  });

  const createDelegation = useCallback(
    async (input: SubmitDelegationInput): Promise<GovernanceDelegation> => {
      try {
        const record = await createMutation.mutateAsync(input);
        queryClient.setQueryData<GovernanceDelegation[]>(queryKey, (prev) => [
          record,
          ...(prev ?? []),
        ]);
        return record;
      } catch (err) {
        throw err instanceof Error ? err : new Error("Failed to create delegation");
      }
    },
    [createMutation, queryClient, queryKey]
  );

  const revoke = useCallback(
    async (delegationId: string, delegatorAddress: string): Promise<GovernanceDelegation> => {
      try {
        const record = await revokeMutation.mutateAsync({ delegationId, delegatorAddress });
        queryClient.setQueryData<GovernanceDelegation[]>(queryKey, (prev) =>
          (prev ?? []).map((d) => (d.id === record.id ? record : d))
        );
        return record;
      } catch (err) {
        throw err instanceof Error ? err : new Error("Failed to revoke delegation");
      }
    },
    [revokeMutation, queryClient, queryKey]
  );

  const load = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey]);

  const delegations = query.data ?? [];

  let error: string | null = null;
  if (query.error) {
    error = query.error instanceof Error ? query.error.message : String(query.error);
  }
  if (createMutation.error) {
    error =
      createMutation.error instanceof Error
        ? createMutation.error.message
        : String(createMutation.error);
  }
  if (revokeMutation.error) {
    error =
      revokeMutation.error instanceof Error
        ? revokeMutation.error.message
        : String(revokeMutation.error);
  }

  return {
    delegations,
    isLoading: query.isLoading || query.isFetching,
    error,
    createDelegation,
    revoke,
    reload: load,
  };
}
