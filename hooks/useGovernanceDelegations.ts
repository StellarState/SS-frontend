"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchGovernanceDelegations,
  requestDelegationChallenge,
  revokeGovernanceDelegation,
  submitGovernanceDelegation,
  type SubmitDelegationInput,
} from "@/lib/api/governanceDelegation";
import { signChallengeWithTimeout } from "@/lib/auth";
import type { GovernanceDelegation } from "@/lib/governanceDelegation";

export function useGovernanceDelegations(
  keyId: string,
  jwt?: string | null
) {
  const [delegations, setDelegations] = useState<GovernanceDelegation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!keyId) {
      setDelegations([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const rows = await fetchGovernanceDelegations(keyId, jwt ?? undefined);
      setDelegations(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load delegations");
      setDelegations([]);
    } finally {
      setIsLoading(false);
    }
  }, [keyId, jwt]);

  useEffect(() => {
    void load();
  }, [load]);

  const signPayload = useCallback(async (address: string): Promise<string> => {
    const { challengeXdr } = await requestDelegationChallenge(address);
    return signChallengeWithTimeout(challengeXdr);
  }, []);

  const createDelegation = useCallback(
    async (input: SubmitDelegationInput): Promise<GovernanceDelegation> => {
      setError(null);
      const signedXdr = await signPayload(input.delegatorAddress);
      const record = await submitGovernanceDelegation(
        input,
        signedXdr,
        jwt ?? undefined
      );
      setDelegations((prev) => [record, ...prev]);
      return record;
    },
    [jwt, signPayload]
  );

  const revoke = useCallback(
    async (delegationId: string, delegatorAddress: string): Promise<GovernanceDelegation> => {
      setError(null);
      const signedXdr = await signPayload(delegatorAddress);
      const record = await revokeGovernanceDelegation(
        delegationId,
        signedXdr,
        jwt ?? undefined
      );
      setDelegations((prev) =>
        prev.map((d) => (d.id === record.id ? record : d))
      );
      return record;
    },
    [jwt, signPayload]
  );

  return {
    delegations,
    isLoading,
    error,
    createDelegation,
    revoke,
    reload: load,
  };
}
