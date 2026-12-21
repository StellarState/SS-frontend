"use client";

/**
 * Shared typed data table (#847), built on components/ui/table.tsx.
 *
 * One place for sorting (announced to screen readers via aria-sort and a
 * live region), client pagination, loading skeletons, empty state,
 * accessible headers/caption, and a stacked card layout on small screens
 * (each cell shows its column header via data-label).
 */

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface DataTableColumn<Row> {
  id: string;
  header: ReactNode;
  /** Plain-text header used for the mobile stacked label / sort announcement. */
  label?: string;
  cell: (row: Row) => ReactNode;
  sortable?: boolean;
  sortValue?: (row: Row) => string | number;
  align?: "left" | "right" | "center";
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableProps<Row> {
  columns: DataTableColumn<Row>[];
  data: Row[];
  getRowId: (row: Row) => string;
  caption?: string;
  emptyMessage?: ReactNode;
  isLoading?: boolean;
  loadingRows?: number;
  /** Enables client-side pagination when set. */
  pageSize?: number;
  initialSort?: { columnId: string; direction: "asc" | "desc" };
  onRowClick?: (row: Row) => void;
  rowClassName?: (row: Row) => string | undefined;
  rowProps?: (row: Row) => Record<string, string | undefined>;
  rowTestId?: (row: Row) => string;
  testId?: string;
  className?: string;
}

export function DataTable<Row>({
  columns,
  data,
  getRowId,
  caption,
  emptyMessage = "No records found.",
  isLoading = false,
  loadingRows = 4,
  pageSize,
  initialSort,
  onRowClick,
  rowClassName,
  rowProps,
  rowTestId,
  testId,
  className,
}: DataTableProps<Row>) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sort) return data;
    const column = columns.find((entry) => entry.id === sort.columnId);
    if (!column?.sortValue) return data;
    const direction = sort.direction === "asc" ? 1 : -1;
    return [...data].sort((a, b) => {
      const av = column.sortValue!(a);
      const bv = column.sortValue!(b);
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * direction;
      }
      return String(av).localeCompare(String(bv)) * direction;
    });
  }, [columns, data, sort]);

  const pageCount = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const safePage = Math.min(page, pageCount - 1);
  const visible = pageSize
    ? sorted.slice(safePage * pageSize, safePage * pageSize + pageSize)
    : sorted;

  const toggleSort = (column: DataTableColumn<Row>) => {
    setPage(0);
    setSort((current) =>
      current?.columnId === column.id
        ? { columnId: column.id, direction: current.direction === "asc" ? "desc" : "asc" }
        : { columnId: column.id, direction: "asc" }
    );
  };

  const sortAnnouncement = sort
    ? `Sorted by ${columns.find((c) => c.id === sort.columnId)?.label ?? sort.columnId}, ${
        sort.direction === "asc" ? "ascending" : "descending"
      }`
    : "";

  return (
    <div className={className}>
      <p aria-live="polite" className="sr-only">
        {sortAnnouncement}
      </p>
      <Table data-testid={testId} className="block sm:table">
        {caption ? <TableCaption className="text-left">{caption}</TableCaption> : null}
        <TableHeader className="hidden sm:table-header-group">
          <TableRow>
            {columns.map((column) => {
              const active = sort?.columnId === column.id;
              return (
                <TableHead
                  key={column.id}
                  scope="col"
                  aria-sort={
                    column.sortable
                      ? active
                        ? sort.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                      : undefined
                  }
                  className={cn(
                    column.align === "right" && "text-right",
                    column.align === "center" && "text-center",
                    column.headerClassName
                  )}
                >
                  {column.sortable ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-ml-2 h-8 px-2 font-medium"
                      onClick={() => toggleSort(column)}
                      aria-label={`Sort by ${column.label ?? column.id}`}
                      data-testid={`data-table-sort-${column.id}`}
                    >
                      {column.header}
                      {active ? (
                        sort.direction === "asc" ? (
                          <ArrowUp aria-hidden="true" className="size-3.5" />
                        ) : (
                          <ArrowDown aria-hidden="true" className="size-3.5" />
                        )
                      ) : (
                        <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-50" />
                      )}
                    </Button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody className="block sm:table-row-group">
          {isLoading ? (
            Array.from({ length: loadingRows }, (_, index) => (
              // Static placeholder list: skeleton rows never reorder.
              <TableRow key={`loading-${index}`} className="block sm:table-row">
                <TableCell colSpan={columns.length} className="block sm:table-cell">
                  <Skeleton className="h-10 w-full" />
                </TableCell>
              </TableRow>
            ))
          ) : visible.length === 0 ? (
            <TableRow className="block sm:table-row">
              <TableCell
                colSpan={columns.length}
                className="block py-8 text-center text-muted-foreground sm:table-cell"
                data-testid="data-table-empty"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            visible.map((row) => (
              <TableRow
                key={getRowId(row)}
                data-testid={rowTestId?.(row)}
                {...rowProps?.(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  "mb-3 block rounded-md border sm:mb-0 sm:table-row sm:rounded-none sm:border-0 sm:border-b",
                  onRowClick && "cursor-pointer",
                  rowClassName?.(row)
                )}
              >
                {columns.map((column) => (
                  <TableCell
                    key={column.id}
                    data-label={column.label}
                    className={cn(
                      "flex items-center justify-between gap-4 py-2 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:py-4 sm:before:content-none",
                      column.align === "right" && "sm:text-right",
                      column.align === "center" && "sm:text-center",
                      column.cellClassName
                    )}
                  >
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      {pageSize && pageCount > 1 ? (
        <div className="flex items-center justify-between pt-3">
          <p className="text-sm text-muted-foreground" data-testid="data-table-page">
            Page {safePage + 1} of {pageCount}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage === 0}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              data-testid="data-table-prev"
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
              data-testid="data-table-next"
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
