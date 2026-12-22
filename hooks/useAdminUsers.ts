"use client";

import { useMemo } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  fetchAdminUsers,
  normalizeAdminUsersExtendedResponse,
  updateAdminUserRole,
  suspendAdminUser,
  unsuspendAdminUser,
  flagUser,
  unflagUser,
  type AdminUserRowExtended,
  type AdminUserRole,
} from "@/lib/api/adminUsers";
import { updateUserKycStatus, type KycStatus } from "@/lib/api/kyc";
import { toast } from "sonner";
import { queryKeys } from "@/lib/queryKeys";

export function useAdminUsers(search: string, jwt?: string | null) {
  const queryClient = useQueryClient();

  const usersQuery = useInfiniteQuery({
    queryKey: queryKeys.admin.users(search),
    queryFn: ({ pageParam }) =>
      fetchAdminUsers(search, pageParam as string | undefined, jwt ?? undefined).then(
        normalizeAdminUsersExtendedResponse
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    staleTime: 30 * 1000,
  });

  const users = useMemo(
    () => usersQuery.data?.pages.flatMap((page) => page.users) ?? [],
    [usersQuery.data]
  );

  const invalidateUsers = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.usersAll });

  const roleMutation = useMutation({
    mutationFn: ({ wallet, role }: { wallet: string; role: AdminUserRole }) =>
      updateAdminUserRole(wallet, role, jwt ?? undefined),
    onSuccess: (_data, variables) => {
      toast.success(`Role updated to ${variables.role}`);
      void invalidateUsers();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const suspendMutation = useMutation({
    mutationFn: ({ wallet, suspended }: { wallet: string; suspended: boolean }) =>
      suspended
        ? suspendAdminUser(wallet, jwt ?? undefined)
        : unsuspendAdminUser(wallet, jwt ?? undefined),
    onSuccess: (_data, variables) => {
      toast.success(variables.suspended ? "User suspended" : "User unsuspended");
      void invalidateUsers();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const kycMutation = useMutation({
    mutationFn: ({
      wallet,
      status,
      reason,
    }: {
      wallet: string;
      status: KycStatus;
      reason?: string;
    }) => updateUserKycStatus(wallet, status, reason, jwt ?? undefined),
    onSuccess: (_data, variables) => {
      toast.success(`KYC status set to ${variables.status}`);
      void invalidateUsers();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const flagMutation = useMutation({
    mutationFn: ({ wallet, flag, why }: { wallet: string; flag: boolean; why?: string }) =>
      flag
        ? flagUser(wallet, why ?? "", jwt ?? undefined)
        : unflagUser(wallet, jwt ?? undefined),
    onSuccess: (_data, variables) => {
      toast.success(
        variables.flag ? "Account flagged for review" : "Review flag removed"
      );
      void invalidateUsers();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return {
    users,
    isLoading: usersQuery.isLoading,
    hasNextPage: usersQuery.hasNextPage,
    isFetchingNextPage: usersQuery.isFetchingNextPage,
    fetchNextPage: usersQuery.fetchNextPage,
    roleMutation,
    suspendMutation,
    kycMutation,
    flagMutation,
  };
}
