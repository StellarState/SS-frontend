"use client";

/**
 * QueryState (#858)
 *
 * One consistent way to render the loading, empty and error states of a data
 * view. Pass the React Query result and render the success state as a
 * function of its data; QueryState decides which state to show.
 *
 *   <QueryState
 *     query={query}
 *     loading={<ListSkeleton />}
 *     empty={{ title: "No invoices yet", description: "Create one to get started." }}
 *   >
 *     {(invoices) => <InvoiceList invoices={invoices} />}
 *   </QueryState>
 *
 * A failed request never leaves a blank area: the error state is announced to
 * assistive tech and always offers a retry. See docs/QUERY_STATE.md.
 */

import type { ReactNode } from "react";
import { AlertTriangle, Inbox, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** The subset of a React Query result QueryState reads. */
export interface QueryLike<TData> {
  data?: TData;
  isLoading?: boolean;
  isError?: boolean;
  error?: unknown;
  isFetching?: boolean;
  refetch?: () => unknown;
}

export interface EmptyStateContent {
  title: string;
  /** Explains what the user can do next. */
  description?: string;
  /** Optional call to action, e.g. a link or button to create the first item. */
  action?: ReactNode;
}

export interface ErrorSlotProps {
  error: unknown;
  retry: () => void;
  isRetrying: boolean;
}

export interface QueryStateProps<TData> {
  query: QueryLike<TData>;
  children: (data: TData) => ReactNode;
  /** Shown while the first load is in flight. Defaults to a skeleton block. */
  loading?: ReactNode;
  /** Shown when the request succeeded with no data. */
  empty?: EmptyStateContent | ReactNode;
  /** Replaces the default error panel. */
  error?: (props: ErrorSlotProps) => ReactNode;
  /** Title of the default error panel. */
  errorTitle?: string;
  /** Decides whether loaded data counts as empty. Defaults to null/[] checks. */
  isEmpty?: (data: TData) => boolean;
  className?: string;
}

export function defaultIsEmpty(data: unknown): boolean {
  if (data === null || data === undefined) return true;
  if (Array.isArray(data)) return data.length === 0;
  if (typeof data === "object" && "pages" in data && Array.isArray(data.pages)) {
    return data.pages.every((page: unknown) => {
      if (Array.isArray(page)) return page.length === 0;
      if (page && typeof page === "object") {
        const values = Object.values(page).filter(Array.isArray);
        return values.length > 0 && values.every((v) => v.length === 0);
      }
      return page === null || page === undefined;
    });
  }
  return false;
}

function isEmptyContent(value: unknown): value is EmptyStateContent {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "title" in value &&
    typeof (value as { title: unknown }).title === "string" &&
    !("$$typeof" in value)
  );
}

export function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return "Something went wrong while loading this data.";
}

export function QueryStateSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-3", className)} data-testid="query-state-loading" aria-busy="true">
      <span className="sr-only" role="status">
        Loading…
      </span>
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={`query-state-row-${row}`} className="h-12 w-full" />
      ))}
    </div>
  );
}

export function QueryStateEmpty({ title, description, action, className }: EmptyStateContent & { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center",
        className,
      )}
      data-testid="query-state-empty"
    >
      <Inbox className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function QueryStateError({
  title = "We couldn't load this",
  error,
  retry,
  isRetrying,
  className,
}: ErrorSlotProps & { title?: string; className?: string }) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-6 py-10 text-center",
        className,
      )}
      data-testid="query-state-error"
    >
      <AlertTriangle className="h-6 w-6 text-destructive" aria-hidden="true" />
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{errorText(error)}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2"
        onClick={retry}
        disabled={isRetrying}
        data-testid="query-state-retry"
      >
        <RotateCw className={cn("mr-2 h-4 w-4", isRetrying && "animate-spin")} aria-hidden="true" />
        {isRetrying ? "Retrying…" : "Try again"}
      </Button>
    </div>
  );
}

export function QueryState<TData>({
  query,
  children,
  loading,
  empty,
  error: renderError,
  errorTitle,
  isEmpty = defaultIsEmpty,
  className,
}: QueryStateProps<TData>) {
  const retry = () => {
    void query.refetch?.();
  };
  const isRetrying = Boolean(query.isFetching);

  if (query.isLoading) {
    return <>{loading ?? <QueryStateSkeleton className={className} />}</>;
  }

  if (query.isError && query.data === undefined) {
    const slotProps: ErrorSlotProps = { error: query.error, retry, isRetrying };
    return (
      <>
        {renderError ? (
          renderError(slotProps)
        ) : (
          <QueryStateError {...slotProps} title={errorTitle} className={className} />
        )}
      </>
    );
  }

  if (query.data === undefined || isEmpty(query.data)) {
    if (isEmptyContent(empty)) return <QueryStateEmpty {...empty} className={className} />;
    if (empty !== undefined) return <>{empty}</>;
    return (
      <QueryStateEmpty
        title="Nothing here yet"
        description="Check back later or adjust your filters."
        className={className}
      />
    );
  }

  return <>{children(query.data)}</>;
}
