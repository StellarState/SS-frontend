"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { fetchAuditLog, type AuditLogEntry } from "@/lib/api/creatorKeysGovernance";
import { truncateAddress } from "@/lib/stellar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { X } from "lucide-react";
import { DataTable } from "@/components/ui/data-table";
import { ModalSheet } from "@/components/ui/modal-dialog";
import { SheetTitle } from "@/components/ui/sheet";

const ACTION_TYPE_FILTERS = [
  { value: "all", label: "All actions" },
  { value: "invoice_approve", label: "Invoice Approve" },
  { value: "invoice_reject", label: "Invoice Reject" },
  { value: "key_whitelist_update", label: "Whitelist Update" },
  { value: "supply_cap_update", label: "Supply Cap Update" },
] as const;

function formatCreatedAt(createdAt: string): { relative: string; absolute: string } {
  const date = new Date(createdAt);
  return {
    relative: Number.isNaN(date.getTime())
      ? "—"
      : formatDistanceToNow(date, { addSuffix: true }),
    absolute: Number.isNaN(date.getTime()) ? "" : date.toLocaleString(),
  };
}

export function AuditLogViewer() {
  const { jwt } = useAuth();
  const [actionType, setActionType] = useState<string>("all");
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);

  const filterParam = actionType === "all" ? undefined : actionType;

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  } = useInfiniteQuery({
    queryKey: ["admin-audit-log", filterParam, jwt],
    queryFn: ({ pageParam }) =>
      fetchAuditLog(pageParam as string | undefined, filterParam, jwt ?? undefined),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    enabled: Boolean(jwt),
  });

  const entries = useMemo(
    () => data?.pages.flatMap((page) => page.entries) ?? [],
    [data]
  );

  const sentinelRef = useRef<HTMLDivElement>(null);

  const handleIntersect = useCallback(
    (observerEntries: IntersectionObserverEntry[]) => {
      if (observerEntries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    },
    [fetchNextPage, hasNextPage, isFetchingNextPage]
  );

  const observer = useMemo(() => {
    if (typeof window === "undefined") return null;
    return new IntersectionObserver(handleIntersect, { rootMargin: "200px" });
  }, [handleIntersect]);

  const sentinelRefCallback = useCallback(
    (node: HTMLDivElement | null) => {
      if (observer) {
        if (sentinelRef.current) observer.unobserve(sentinelRef.current);
        if (node) observer.observe(node);
      }
      sentinelRef.current = node;
    },
    [observer]
  );

  return (
    <div className="space-y-4" data-testid="audit-log-viewer">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Audit Log</h2>
        <Select value={actionType} onValueChange={setActionType}>
          <SelectTrigger className="w-56" data-testid="audit-log-action-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ACTION_TYPE_FILTERS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={`placeholder-${i}`} className="h-12 w-full" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <Card>
          <CardContent
            className="py-10 text-center text-sm text-muted-foreground"
            data-testid="audit-log-empty"
          >
            No audit log entries found.
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-md border">
          <DataTable
            caption="Audit log entries"
            data={entries}
            getRowId={(entry) => entry.id}
            rowTestId={(entry) => `audit-log-row-${entry.id}`}
            onRowClick={setSelectedEntry}
            columns={[
              { id: "actor", label: "Actor", header: "Actor", sortable: true, sortValue: (entry) => entry.actorWallet, cellClassName: "font-mono", cell: (entry) => truncateAddress(entry.actorWallet) },
              { id: "action", label: "Action", header: "Action", sortable: true, sortValue: (entry) => entry.actionType, cell: (entry) => entry.actionType },
              { id: "target", label: "Target", header: "Target", cellClassName: "font-mono", cell: (entry) => entry.targetId },
              { id: "time", label: "Time", header: "Time", sortable: true, sortValue: (entry) => entry.createdAt, cellClassName: "text-muted-foreground", cell: (entry) => { const { relative, absolute } = formatCreatedAt(entry.createdAt); return <span title={absolute}>{relative}</span>; } },
            ]}
          />
        </div>
      )}

      <div ref={sentinelRefCallback} data-testid="audit-log-sentinel" />

      {isFetchingNextPage && (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
        </div>
      )}

      <ModalSheet
        open={selectedEntry !== null}
        onOpenChange={(next) => {
          if (!next) setSelectedEntry(null);
        }}
        className="w-full max-w-md overflow-y-auto p-0 sm:max-w-md"
        data-testid="audit-log-detail-drawer"
      >
        {selectedEntry && (
          <Card className="h-full w-full max-w-md overflow-y-auto rounded-none">
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <SheetTitle className="text-lg font-semibold">Audit Entry</SheetTitle>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSelectedEntry(null)}
                  aria-label="Close audit entry detail"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <pre className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-xs">
                {JSON.stringify(selectedEntry.payload, null, 2)}
              </pre>
            </CardContent>
          </Card>
        )}
      </ModalSheet>
    </div>
  );
}
