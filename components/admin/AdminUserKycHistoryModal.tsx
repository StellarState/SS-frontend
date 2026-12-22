"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AdminUserRowExtended } from "@/lib/api/adminUsers";
import { fetchKycHistory } from "@/lib/api/kyc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { KycStatusBadge, shortenWallet } from "@/components/admin/AdminUserBadges";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ModalDialog } from "@/components/ui/modal-dialog";

export function AdminUserKycHistoryModal({
  user,
  onClose,
  token,
}: {
  user: AdminUserRowExtended;
  onClose: () => void;
  token?: string;
}) {
  const historyQuery = useQuery({
    queryKey: ["admin-kyc-history", user.wallet],
    queryFn: () => fetchKycHistory(user.wallet, undefined, token),
    enabled: Boolean(user.wallet),
    staleTime: 30 * 1000,
  });

  const entries = useMemo(() => {
    const list = historyQuery.data?.history ?? [];
    return [...list].sort((a, b) => {
      const aTime = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
      const bTime = b.submitted_at ? new Date(b.submitted_at).getTime() : 0;
      if (Number.isNaN(aTime) || Number.isNaN(bTime)) return 0;
      return bTime - aTime;
    });
  }, [historyQuery.data]);

  return (
    <ModalDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      aria-label={`KYC history for ${shortenWallet(user.wallet)}`}
      data-testid="kyc-history-modal"
      className="sm:max-w-2xl"
    >
      <div className="w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-lg border border-border bg-background p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <DialogTitle className="text-lg font-bold">KYC History</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground font-mono">
              {user.wallet}
            </DialogDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} data-testid="kyc-history-close">
            Close
          </Button>
        </div>

        {historyQuery.isLoading ? (
          <div className="space-y-2" data-testid="kyc-history-loading">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : historyQuery.isError ? (
          <p className="py-6 text-center text-sm text-destructive" data-testid="kyc-history-error">
            Failed to load KYC history.
          </p>
        ) : entries.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground" data-testid="kyc-history-empty">
            No KYC submissions recorded.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="kyc-history-table">
              <thead className="border-b bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">Submitted</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Reviewed</th>
                  <th className="p-3 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {entries.map((entry) => (
                  <tr key={entry.id} data-testid={`kyc-history-entry-${entry.id}`}>
                    <td className="p-3 whitespace-nowrap">
                      {entry.submitted_at
                        ? new Date(entry.submitted_at).toLocaleString()
                        : "—"}
                    </td>
                    <td className="p-3">
                      <KycStatusBadge status={entry.status} />
                    </td>
                    <td className="p-3 text-muted-foreground whitespace-nowrap">
                      {entry.reviewed_at ? new Date(entry.reviewed_at).toLocaleString() : "—"}
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {entry.rejection_reason ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
