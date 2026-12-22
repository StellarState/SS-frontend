"use client";

/**
 * Admin User Management Table (#305, #451)
 *
 * Searchable, paginated table of platform users for admins:
 *  - wallet, email, KYC status, accreditation tier, and join date columns,
 *  - search filtering by wallet address or email,
 *  - manual KYC approve/reject with a required reason,
 *  - flag/unflag an account for review,
 *  - KYC history modal listing every submission, newest first,
 *  - per-user role dropdown with a save confirmation modal,
 *  - suspend/unsuspend actions with a confirmation modal,
 *  - suspended and flagged users shown with a distinct visual treatment.
 */

import { useState } from "react";
import type { AdminUserRowExtended, AdminUserRole } from "@/lib/api/adminUsers";
import type { KycStatus } from "@/lib/api/kyc";
import { useAuth } from "@/context/AuthContext";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAdminUsers } from "@/hooks/useAdminUsers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Flag, History, CheckCircle2, XCircle } from "lucide-react";
import {
  ACCREDITATION_LABELS,
  KycStatusBadge,
  ROLES,
  shortenWallet,
} from "@/components/admin/AdminUserBadges";
import { AdminUserKycHistoryModal } from "@/components/admin/AdminUserKycHistoryModal";
import {
  AdminUserConfirmModals,
  DECISION_COPY,
  type DecisionKind,
} from "@/components/admin/AdminUserConfirmModals";

export function AdminUsersTable() {
  usePageTitle("Admin User Management");
  const { jwt } = useAuth();

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleChange, setRoleChange] = useState<{
    user: AdminUserRowExtended;
    role: AdminUserRole;
  } | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<AdminUserRowExtended | null>(null);
  const [decision, setDecision] = useState<{
    kind: DecisionKind;
    user: AdminUserRowExtended;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [historyUser, setHistoryUser] = useState<AdminUserRowExtended | null>(null);

  const {
    users,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    roleMutation,
    suspendMutation,
    kycMutation,
    flagMutation,
  } = useAdminUsers(search, jwt);

  function applySearch() {
    setSearch(searchInput.trim());
  }

  function openDecision(kind: DecisionKind, user: AdminUserRowExtended) {
    setReason("");
    setDecision({ kind, user });
  }

  function submitDecision() {
    if (!decision) return;
    const copy = DECISION_COPY[decision.kind];
    if (copy.reasonRequired && reason.trim().length === 0) {
      toast.error("A reason is required for this action.");
      return;
    }
    const trimmed = reason.trim();
    const onSuccess = () => {
      setDecision(null);
      setReason("");
    };

    switch (decision.kind) {
      case "approve":
        kycMutation.mutate(
          {
            wallet: decision.user.wallet,
            status: "approved",
            reason: trimmed || undefined,
          },
          { onSuccess }
        );
        break;
      case "reject":
        kycMutation.mutate(
          {
            wallet: decision.user.wallet,
            status: "rejected",
            reason: trimmed,
          },
          { onSuccess }
        );
        break;
      case "flag":
        flagMutation.mutate(
          { wallet: decision.user.wallet, flag: true, why: trimmed },
          { onSuccess }
        );
        break;
      case "unflag":
        flagMutation.mutate(
          { wallet: decision.user.wallet, flag: false },
          { onSuccess }
        );
        break;
    }
  }

  const decisionPending = kycMutation.isPending || flagMutation.isPending;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold">Platform Users</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex gap-2"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              applySearch();
            }}
          >
            <Input
              placeholder="Search by wallet address or email"
              aria-label="Search by wallet address or email"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              data-testid="user-search-input"
            />
            <Button type="submit" variant="outline" data-testid="user-search-button">
              Search
            </Button>
          </form>

          {isLoading ? (
            <div className="space-y-2" data-testid="users-loading">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground" data-testid="empty-users">
              No users found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm" data-testid="admin-users-table">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="p-3 font-medium">Wallet</th>
                    <th className="p-3 font-medium">Email</th>
                    <th className="p-3 font-medium">KYC Status</th>
                    <th className="p-3 font-medium">Accreditation</th>
                    <th className="p-3 font-medium">Role</th>
                    <th className="p-3 font-medium">Status</th>
                    <th className="p-3 font-medium">Joined</th>
                    <th className="p-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {users.map((user) => {
                    const isFlagged = user.flagged || user.kyc_status === "flagged";
                    return (
                      <tr
                        key={user.wallet}
                        className={
                          user.suspended
                            ? "bg-destructive/5"
                            : isFlagged
                              ? "bg-amber-500/5"
                              : undefined
                        }
                        data-testid={`user-row-${user.wallet}`}
                        data-suspended={user.suspended ? "true" : "false"}
                        data-kyc-status={user.kyc_status}
                        data-flagged={isFlagged ? "true" : "false"}
                      >
                        <td className="p-3 font-mono text-xs">{shortenWallet(user.wallet)}</td>
                        <td className="p-3 text-muted-foreground" data-testid={`user-email-${user.wallet}`}>
                          {user.email || "—"}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <KycStatusBadge status={user.kyc_status} />
                            {isFlagged && (
                              <Flag
                                className="size-3.5 text-amber-600"
                                aria-label="Flagged for review"
                              />
                            )}
                          </div>
                          {user.flag_reason && (
                            <p className="mt-1 max-w-[16rem] text-xs text-muted-foreground">
                              {user.flag_reason}
                            </p>
                          )}
                        </td>
                        <td className="p-3">
                          <Badge variant="outline" className="text-xs">
                            {ACCREDITATION_LABELS[user.accreditation_tier] ?? user.accreditation_tier}
                          </Badge>
                        </td>
                        <td className="p-3">
                          <Select
                            value={user.role}
                            onValueChange={(value) =>
                              setRoleChange({ user, role: value as AdminUserRole })
                            }
                          >
                            <SelectTrigger
                              className="w-28"
                              aria-label={`Role for ${shortenWallet(user.wallet)}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ROLES.map((role) => (
                                <SelectItem key={role} value={role}>
                                  {role}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="p-3">
                          {user.suspended ? (
                            <Badge variant="destructive" data-testid="user-status-suspended">
                              Suspended
                            </Badge>
                          ) : (
                            <Badge variant="secondary" data-testid="user-status-active">
                              Active
                            </Badge>
                          )}
                        </td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap">
                          {new Date(user.joined_at).toLocaleDateString()}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setHistoryUser(user)}
                              data-testid={`user-kyc-history-${user.wallet}`}
                              aria-label={`View KYC history for ${shortenWallet(user.wallet)}`}
                            >
                              <History className="mr-1 size-3.5" />
                              History
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openDecision("approve", user)}
                              disabled={user.kyc_status === "approved"}
                              data-testid={`user-kyc-approve-${user.wallet}`}
                            >
                              <CheckCircle2 className="mr-1 size-3.5" />
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openDecision("reject", user)}
                              disabled={user.kyc_status === "rejected"}
                              data-testid={`user-kyc-reject-${user.wallet}`}
                            >
                              <XCircle className="mr-1 size-3.5" />
                              Reject
                            </Button>
                            <Button
                              variant={isFlagged ? "outline" : "destructive"}
                              size="sm"
                              onClick={() => openDecision(isFlagged ? "unflag" : "flag", user)}
                              data-testid={`user-flag-toggle-${user.wallet}`}
                            >
                              <Flag className="mr-1 size-3.5" />
                              {isFlagged ? "Unflag" : "Flag"}
                            </Button>
                            <Button
                              variant={user.suspended ? "outline" : "destructive"}
                              size="sm"
                              onClick={() => setSuspendTarget(user)}
                              data-testid={`user-suspend-toggle-${user.wallet}`}
                            >
                              {user.suspended ? "Unsuspend" : "Suspend"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {hasNextPage && (
            <div className="text-center">
              <Button
                variant="outline"
                onClick={() => void fetchNextPage()}
                disabled={isFetchingNextPage}
                data-testid="users-load-more"
              >
                {isFetchingNextPage ? "Loading..." : "Load more"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <AdminUserConfirmModals
        roleChange={roleChange}
        suspendTarget={suspendTarget}
        decision={decision}
        reason={reason}
        onReasonChange={setReason}
        onRoleCancel={() => setRoleChange(null)}
        onRoleConfirm={() => {
          if (!roleChange) return;
          roleMutation.mutate(
            {
              wallet: roleChange.user.wallet,
              role: roleChange.role,
            },
            { onSuccess: () => setRoleChange(null) }
          );
        }}
        rolePending={roleMutation.isPending}
        onSuspendCancel={() => setSuspendTarget(null)}
        onSuspendConfirm={() => {
          if (!suspendTarget) return;
          suspendMutation.mutate(
            {
              wallet: suspendTarget.wallet,
              suspended: !suspendTarget.suspended,
            },
            { onSuccess: () => setSuspendTarget(null) }
          );
        }}
        suspendPending={suspendMutation.isPending}
        onDecisionCancel={() => setDecision(null)}
        onDecisionConfirm={submitDecision}
        decisionPending={decisionPending}
      />

      {historyUser && (
        <AdminUserKycHistoryModal
          user={historyUser}
          token={jwt ?? undefined}
          onClose={() => setHistoryUser(null)}
        />
      )}
    </div>
  );
}
