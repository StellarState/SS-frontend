"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchInvoices } from "@/lib/api/invoices";
import { resolveInvoiceCategory, type Invoice, type InvoiceCategory } from "@/lib/api/types";
import { useNoteIndex } from "@/hooks/useNoteIndex";
import { filterByTags } from "@/lib/invoiceNotes";
import { isExpired } from "@/components/marketplace/countdown-timer";
import type { FundingStatus, MarketplaceFilterState } from "@/components/marketplace/FilterPanel";
import {
  searchInvoices,
  sortInvoices,
  type MarketplaceSort,
  SORT_OPTIONS,
} from "@/components/marketplace/MarketplaceSearchBar";
import {
  EMPTY_TAXONOMY_FILTERS,
  applyTaxonomyFilters,
  filterByTaxonomy,
  hasActiveTaxonomyFilters,
  parseTaxonomyFilters,
  removeTaxonomyFilterValue,
  sectorCounts,
  toggleTaxonomyFilter,
  type InvoiceCategory as Sector,
  type FilterChip,
  type TaxonomyFilterState,
} from "@/lib/invoiceTaxonomy";
import { hasVerifiedAttestation } from "@/lib/attestations";
import type { SortDirection, SortField } from "@/components/marketplace/MarketplaceInvoiceRow";
import { queryKeys } from "@/lib/queryKeys";

export const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 25;

function parsePageSize(raw: string | null): PageSize {
  const parsed = Number(raw);
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(parsed)
    ? (parsed as PageSize)
    : DEFAULT_PAGE_SIZE;
}

export function useMarketplaceInvoices() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const initialStatuses = useMemo(() => {
    const raw = searchParams.get("statuses");
    if (!raw) return [];
    return raw.split(",").filter((s) => ["open", "funded", "settled", "expired"].includes(s)) as FundingStatus[];
  }, [searchParams]);

  const initialMinYield = useMemo(() => {
    const raw = searchParams.get("minYield");
    return raw ? Number(raw) || 0 : 0;
  }, [searchParams]);

  const [panelFilters, setPanelFilters] = useState<MarketplaceFilterState>({
    statuses: initialStatuses,
    minYield: initialMinYield,
    fromDate: searchParams.get("fromDate") || "",
    toDate: searchParams.get("toDate") || "",
    minAmount: Number(searchParams.get("minAmount")) || 0,
    maxAmount: Number(searchParams.get("maxAmount")) || 0,
    verifiedAttestation: searchParams.get("verifiedAttestation") === "true",
  });

  const [status, setStatus] = useState<"open" | "funded" | "settled" | "all">(
    (searchParams.get("status") as "open" | "funded" | "settled" | "all") || "all"
  );
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get("search") || "");
  const [sortField, setSortField] = useState<SortField>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [pageSize, setPageSize] = useState<PageSize>(() =>
    parsePageSize(searchParams.get("pageSize"))
  );
  const [taxonomyFilters, setTaxonomyFilters] = useState<TaxonomyFilterState>(
    () => parseTaxonomyFilters(new URLSearchParams(searchParams.toString()))
  );
  const [category, setCategory] = useState<InvoiceCategory>(() => {
    const raw = searchParams.get("category");
    return raw && ["all", "trade_finance", "real_estate", "sme"].includes(raw)
      ? (raw as InvoiceCategory)
      : "all";
  });
  const [namedSort, setNamedSort] = useState<MarketplaceSort | null>(() => {
    const raw = searchParams.get("sort");
    return raw && (SORT_OPTIONS as readonly string[]).includes(raw)
      ? (raw as MarketplaceSort)
      : null;
  });

  const initialCursorRef = useRef<string | undefined>(
    searchParams.get("cursor") ?? undefined
  );

  const updateUrlParams = useCallback(
    (
      newFilters: MarketplaceFilterState,
      newStatus: string,
      newSearch: string,
      newTaxonomy: TaxonomyFilterState = EMPTY_TAXONOMY_FILTERS
    ) => {
      const params = new URLSearchParams();
      if (newFilters.statuses.length > 0) {
        params.set("statuses", newFilters.statuses.join(","));
      }
      if (newFilters.minYield > 0) {
        params.set("minYield", newFilters.minYield.toString());
      }
      if (newFilters.fromDate) {
        params.set("fromDate", newFilters.fromDate);
      }
      if (newFilters.toDate) {
        params.set("toDate", newFilters.toDate);
      }
      if (newFilters.minAmount > 0) {
        params.set("minAmount", newFilters.minAmount.toString());
      }
      if (newFilters.maxAmount > 0) {
        params.set("maxAmount", newFilters.maxAmount.toString());
      }
      if (newFilters.verifiedAttestation) {
        params.set("verifiedAttestation", "true");
      }
      if (newStatus !== "all") {
        params.set("status", newStatus);
      }
      if (newSearch) {
        params.set("search", newSearch);
      }
      applyTaxonomyFilters(params, newTaxonomy);

      const queryString = params.toString();
      const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;
      router.replace(targetUrl, { scroll: false });
    },
    [pathname, router]
  );

  const handleFilterChange = (newFilters: MarketplaceFilterState) => {
    setPanelFilters(newFilters);
    updateUrlParams(newFilters, status, debouncedSearch, taxonomyFilters);
  };

  const handleTaxonomyChange = useCallback(
    (newTaxonomy: TaxonomyFilterState) => {
      setTaxonomyFilters(newTaxonomy);
      updateUrlParams(panelFilters, status, debouncedSearch, newTaxonomy);
    },
    [debouncedSearch, panelFilters, status, updateUrlParams]
  );

  const handleRemoveChip = useCallback(
    (chip: FilterChip) => {
      handleTaxonomyChange(
        removeTaxonomyFilterValue(taxonomyFilters, chip.dimension, chip.value)
      );
    },
    [handleTaxonomyChange, taxonomyFilters]
  );

  const handleClearTaxonomy = useCallback(() => {
    handleTaxonomyChange(EMPTY_TAXONOMY_FILTERS);
  }, [handleTaxonomyChange]);

  const handleToggleSector = useCallback(
    (sector: Sector) => {
      handleTaxonomyChange(toggleTaxonomyFilter(taxonomyFilters, "category", sector));
    },
    [handleTaxonomyChange, taxonomyFilters]
  );

  const handleResetSectors = useCallback(() => {
    handleTaxonomyChange({ ...taxonomyFilters, categories: [] });
  }, [handleTaxonomyChange, taxonomyFilters]);

  const queryParamsObj = useMemo(() => {
    const obj: Record<string, string> = {};
    if (panelFilters.statuses.length > 0) obj.statuses = panelFilters.statuses.join(",");
    if (panelFilters.minYield > 0) obj.minYield = panelFilters.minYield.toString();
    if (panelFilters.fromDate) obj.fromDate = panelFilters.fromDate;
    if (panelFilters.toDate) obj.toDate = panelFilters.toDate;
    if (status !== "all") obj.status = status;
    if (debouncedSearch) obj.search = debouncedSearch;
    if (taxonomyFilters.categories.length > 0) {
      obj.category = taxonomyFilters.categories.join(",");
    }
    if (taxonomyFilters.riskTiers.length > 0) {
      obj.risk = taxonomyFilters.riskTiers.join(",");
    }
    if (taxonomyFilters.regions.length > 0) {
      obj.region = taxonomyFilters.regions.join(",");
    }
    obj.limit = String(pageSize);
    return obj;
  }, [panelFilters, status, debouncedSearch, pageSize, taxonomyFilters]);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isFetching,
  } = useInfiniteQuery({
    queryKey: queryKeys.invoices.list(queryParamsObj),
    queryFn: ({ pageParam, signal }) => fetchInvoices(pageParam as string | undefined, queryParamsObj, signal),
    initialPageParam: initialCursorRef.current as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    refetchInterval: 30 * 1000,
    refetchIntervalInBackground: true,
    staleTime: 60 * 1000,
  });

  const sentinelRef = useRef<HTMLDivElement>(null);

  const handleIntersect = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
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
      (sentinelRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [observer]
  );

  const allInvoices = useMemo(() => {
    const seen = new Set<string>();
    const result: Invoice[] = [];
    for (const page of data?.pages ?? []) {
      for (const invoice of page.invoices) {
        if (seen.has(invoice.id)) continue;
        seen.add(invoice.id);
        result.push(invoice);
      }
    }
    return result;
  }, [data]);

  const liveSectorCounts = useMemo(() => sectorCounts(allInvoices), [allInvoices]);
  const unfilteredSectorCountsRef = useRef(liveSectorCounts);
  if (taxonomyFilters.categories.length === 0) {
    unfilteredSectorCountsRef.current = liveSectorCounts;
  }

  const lastCursor = useMemo(() => {
    const pages = data?.pages;
    if (!pages || pages.length === 0) return undefined;
    return pages.length > 1 ? pages[pages.length - 2]?.next_cursor ?? undefined : undefined;
  }, [data]);

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());

    if (lastCursor) {
      params.set("cursor", lastCursor);
    } else {
      params.delete("cursor");
    }

    if (pageSize !== DEFAULT_PAGE_SIZE) {
      params.set("pageSize", String(pageSize));
    } else {
      params.delete("pageSize");
    }

    if (category !== "all") {
      params.set("category", category);
    } else {
      params.delete("category");
    }

    if (namedSort) {
      params.set("sort", namedSort);
    } else {
      params.delete("sort");
    }

    const next = params.toString();
    if (next !== searchParams.toString()) {
      router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
    }
  }, [lastCursor, pageSize, category, namedSort, pathname, router, searchParams]);

  const handlePageSizeChange = useCallback((value: string) => {
    const next = parsePageSize(value);
    initialCursorRef.current = undefined;
    setPageSize(next);
  }, []);

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearch(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        setDebouncedSearch(value);
        updateUrlParams(panelFilters, status, value, taxonomyFilters);
      }, 300);
    },
    [panelFilters, status, taxonomyFilters, updateUrlParams]
  );

  const handleStatusChange = useCallback(
    (newStatus: "open" | "funded" | "settled" | "all") => {
      setStatus(newStatus);
      updateUrlParams(panelFilters, newStatus, debouncedSearch, taxonomyFilters);
    },
    [panelFilters, debouncedSearch, taxonomyFilters, updateUrlParams]
  );

  const handleSort = useCallback(
    (field: SortField) => {
      setNamedSort(null);
      if (sortField === field) {
        if (sortDirection === "asc") {
          setSortDirection("desc");
        } else {
          setSortField(null);
          setSortDirection("asc");
        }
      } else {
        setSortField(field);
        setSortDirection("asc");
      }
    },
    [sortField, sortDirection]
  );

  const handleNamedSortChange = useCallback((next: MarketplaceSort) => {
    setNamedSort(next);
    setSortField(null);
    setSortDirection("asc");
  }, []);

  const handleCategoryChange = useCallback((next: InvoiceCategory) => {
    setCategory(next);
  }, []);

  const handleClearAll = useCallback(() => {
    const emptyFilters: MarketplaceFilterState = {
      statuses: [],
      minYield: 0,
      fromDate: "",
      toDate: "",
      minAmount: 0,
      maxAmount: 0,
      verifiedAttestation: false,
    };
    setPanelFilters(emptyFilters);
    setStatus("all");
    setSearch("");
    setDebouncedSearch("");
    setSortField(null);
    setSortDirection("asc");
    setTaxonomyFilters(EMPTY_TAXONOMY_FILTERS);
    router.replace(pathname, { scroll: false });
  }, [pathname, router]);

  const filtered = useMemo(() => {
    let result = allInvoices.filter((inv) => {
      const matchesBarStatus = status === "all" || inv.status === status;
      const matchesCategory =
        category === "all" || resolveInvoiceCategory(inv.category) === category;

      let matchesPanelStatus = true;
      if (panelFilters.statuses.length > 0) {
        matchesPanelStatus = panelFilters.statuses.some((st) => {
          if (st === "expired") {
            return isExpired(inv.due_date);
          }
          return inv.status === st;
        });
      }

      let matchesYield = true;
      if (panelFilters.minYield > 0) {
        const y = inv.yield_percentage ?? 0;
        matchesYield = y >= panelFilters.minYield;
      }

      let matchesFromDate = true;
      if (panelFilters.fromDate) {
        const invTime = new Date(inv.due_date).getTime();
        const fromTime = new Date(panelFilters.fromDate).getTime();
        matchesFromDate = invTime >= fromTime;
      }

      let matchesToDate = true;
      if (panelFilters.toDate) {
        const invTime = new Date(inv.due_date).getTime();
        const toTime = new Date(`${panelFilters.toDate}T23:59:59.999Z`).getTime();
        matchesToDate = invTime <= toTime;
      }

      let matchesMinAmount = true;
      if (panelFilters.minAmount > 0) {
        matchesMinAmount = inv.amount >= panelFilters.minAmount;
      }

      let matchesMaxAmount = true;
      if (panelFilters.maxAmount > 0) {
        matchesMaxAmount = inv.amount <= panelFilters.maxAmount;
      }

      const matchesAttestation = panelFilters.verifiedAttestation
        ? hasVerifiedAttestation(inv)
        : true;

      return (
        matchesBarStatus &&
        matchesCategory &&
        matchesPanelStatus &&
        matchesYield &&
        matchesFromDate &&
        matchesToDate &&
        matchesMinAmount &&
        matchesMaxAmount &&
        matchesAttestation
      );
    });

    result = searchInvoices(result, debouncedSearch);

    if (sortField) {
      result = [...result].sort((a, b) => {
        let comparison: number;
        if (sortField === "amount") {
          comparison = a.amount - b.amount;
        } else {
          comparison = new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
        }
        return sortDirection === "asc" ? comparison : -comparison;
      });
    } else if (namedSort) {
      result = sortInvoices(result, namedSort);
    }

    return result;
  }, [
    allInvoices,
    status,
    category,
    debouncedSearch,
    panelFilters,
    sortField,
    sortDirection,
    namedSort,
  ]);

  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const { index: noteIndex } = useNoteIndex();
  const visibleInvoices = useMemo(
    () => filterByTags(filterByTaxonomy(filtered, taxonomyFilters), noteIndex, tagFilter),
    [filtered, taxonomyFilters, noteIndex, tagFilter]
  );

  const hasAnyFilterApplied =
    hasActiveTaxonomyFilters(taxonomyFilters) ||
    panelFilters.statuses.length > 0 ||
    panelFilters.minYield > 0 ||
    Boolean(panelFilters.fromDate) ||
    Boolean(panelFilters.toDate) ||
    panelFilters.minAmount > 0 ||
    panelFilters.maxAmount > 0 ||
    panelFilters.verifiedAttestation ||
    status !== "all" ||
    debouncedSearch !== "";

  return {
    allInvoices,
    visibleInvoices,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    sentinelRefCallback,
    panelFilters,
    status,
    search,
    sortField,
    sortDirection,
    pageSize,
    namedSort,
    category,
    taxonomyFilters,
    unfilteredSectorCounts: unfilteredSectorCountsRef.current,
    tagFilter,
    setTagFilter,
    hasAnyFilterApplied,
    handleFilterChange,
    handleTaxonomyChange,
    handleRemoveChip,
    handleClearTaxonomy,
    handleToggleSector,
    handleResetSectors,
    handleSearchChange,
    handleStatusChange,
    handleSort,
    handleNamedSortChange,
    handleCategoryChange,
    handlePageSizeChange,
    handleClearAll,
  };
}
