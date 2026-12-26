"use client";

import { Suspense, useCallback, useMemo, useRef, useState, useEffect } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchInvoices } from "@/lib/api/invoices";
import { resolveInvoiceCategory, type Invoice, type InvoiceCategory } from "@/lib/api/types";
import { usePageTitle } from "@/hooks/usePageTitle";
import { TagFilter } from "@/components/marketplace/TagFilter";
import { TimelockPendingBanner } from "@/components/governance/TimelockPendingBanner";
import { PromoBanner } from "@/components/promotions/PromoBanner";
import { RecommendedInvoices } from "@/components/marketplace/RecommendedInvoices";
import { ActiveTaxonomyChips } from "@/components/marketplace/ActiveTaxonomyChips";
import { ComparisonProvider } from "@/components/marketplace/InvoiceComparisonContext";
import { FeaturedInvoicesCarousel } from "@/components/marketplace/FeaturedInvoicesCarousel";
import { FilterPanel } from "@/components/marketplace/FilterPanel";
import { InvoiceComparisonBar } from "@/components/marketplace/InvoiceComparisonBar";
import { MarketplaceFilterBar } from "@/components/marketplace/filter-bar";
import { SectorChips } from "@/components/marketplace/SectorChips";
import { TaxonomyFilterPanel } from "@/components/marketplace/TaxonomyFilterPanel";
import {
  SORT_OPTIONS,
  type MarketplaceSort,
} from "@/components/marketplace/MarketplaceSearchBar";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceCardSkeleton } from "@/components/ui/skeletons";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MarketplaceViewTabs } from "@/components/pools/PoolList";
import { ExchangeRateDisclaimer } from "@/components/currency";
import { CurrencyToggle } from "@/components/layout/CurrencyToggle";
import { Loader2 } from "lucide-react";
import {
  InvoiceRow,
  SortHeader,
} from "@/components/marketplace/MarketplaceInvoiceRow";
import {
  useMarketplaceInvoices,
  PAGE_SIZE_OPTIONS,
} from "@/hooks/useMarketplaceInvoices";

const SORT_LABEL_KEYS: Record<MarketplaceSort, string> = {
  newest: "marketplace.newest",
  highest_yield: "marketplace.highestYield",
  closing_soon: "marketplace.closingSoon",
};

function MarketplacePageContent() {
  const { t } = useTranslation();
  usePageTitle(t("marketplace.browseInvoices"));

  const {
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
    taxonomyFilters,
    unfilteredSectorCounts,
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
    handlePageSizeChange,
    handleClearAll,
  } = useMarketplaceInvoices();

  if (isLoading) {
    return (
      <main className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">{t("marketplace.invoiceMarketplace")}</h1>
        <div className="flex flex-col md:flex-row gap-6">
          <div className="w-full md:w-64 shrink-0">
            <Skeleton className="h-64 w-full" />
          </div>
          <div className="flex-1 space-y-4" aria-busy="true" data-testid="marketplace-loading">
            {Array.from({ length: 5 }).map((_, i) => (
              <InvoiceCardSkeleton key={`placeholder-${i}`} />
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <ComparisonProvider>
      <main className="container mx-auto px-4 py-8 pb-24 space-y-8">
        <TimelockPendingBanner />
        <PromoBanner />
        <div className="space-y-3">
          <h1 className="text-2xl font-bold">{t("marketplace.invoiceMarketplace")}</h1>
          <MarketplaceViewTabs active="invoices" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold">{t("marketplace.invoiceMarketplace")}</h1>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/marketplace/offers" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">{t("marketplace.offerNegotiation")}</Link>
              <CurrencyToggle showRate={false} />
            </div>
          </div>
          <SectorChips
            selected={taxonomyFilters.categories}
            onToggle={handleToggleSector}
            onReset={handleResetSectors}
            counts={unfilteredSectorCounts}
          />
        </div>
        <ExchangeRateDisclaimer />

        <FeaturedInvoicesCarousel invoices={allInvoices} />
        <RecommendedInvoices />

        <div className="flex flex-col md:flex-row gap-6">
          <div className="w-full md:w-64 shrink-0 space-y-4">
            <FilterPanel
              filters={panelFilters}
              onFilterChange={handleFilterChange}
              onClear={handleClearAll}
            />
            <div className="rounded-lg border p-4 bg-card">
              <h2 className="mb-4 text-sm font-semibold">{t("marketplace.refine")}</h2>
              <TaxonomyFilterPanel
                filters={taxonomyFilters}
                onFilterChange={handleTaxonomyChange}
              />
            </div>
          </div>

          <div className="flex-1 space-y-4">
            <MarketplaceFilterBar
              status={status}
              search={search}
              onStatusChange={handleStatusChange}
              onSearchChange={handleSearchChange}
              onClear={handleClearAll}
            />

            <ActiveTaxonomyChips
              filters={taxonomyFilters}
              onRemove={handleRemoveChip}
              onClearAll={handleClearTaxonomy}
            />

            {isFetching && !isLoading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground my-4">
                <Loader2 className="size-3 animate-spin" />
                {t("marketplace.refreshing")}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-6 mb-4 mt-4 text-sm text-muted-foreground">
              <SortHeader
                label={t("marketplace.faceValue")}
                field="amount"
                activeField={sortField}
                activeDirection={sortDirection}
                onSort={handleSort}
              />
              <SortHeader
                label={t("marketplace.deadline")}
                field="due_date"
                activeField={sortField}
                activeDirection={sortDirection}
                onSort={handleSort}
              />

              <div className="ml-auto flex items-center gap-2">
                <label
                  htmlFor="marketplace-sort"
                  className="text-xs text-muted-foreground"
                >
                  {t("marketplace.sort")}
                </label>
                <Select
                  value={namedSort ?? "newest"}
                  onValueChange={(value) =>
                    handleNamedSortChange(value as MarketplaceSort)
                  }
                >
                  <SelectTrigger
                    id="marketplace-sort"
                    className="h-8 w-[9.5rem]"
                    data-testid="marketplace-sort-select"
                  >
                    <SelectValue>{t(SORT_LABEL_KEYS[namedSort ?? "newest"])}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {SORT_OPTIONS.map((option) => (
                      <SelectItem key={option} value={option}>
                        {t(SORT_LABEL_KEYS[option])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <label
                  htmlFor="marketplace-page-size"
                  className="text-xs text-muted-foreground"
                >
                  {t("marketplace.perPage")}
                </label>
                <Select
                  value={String(pageSize)}
                  onValueChange={handlePageSizeChange}
                >
                  <SelectTrigger
                    id="marketplace-page-size"
                    className="h-8 w-[72px]"
                    data-testid="page-size-select"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {size}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-4">
              <TagFilter selected={tagFilter} onChange={setTagFilter} />
              {visibleInvoices.length === 0 ? (
                <div
                  className="space-y-4 py-12 text-center text-muted-foreground"
                  data-testid="no-invoices-msg"
                >
                  <p>
                    {hasAnyFilterApplied
                      ? t("marketplace.noMatch")
                      : t("marketplace.empty")}
                  </p>
                  {hasAnyFilterApplied && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleClearAll}
                      data-testid="empty-state-clear-filters"
                    >
                      {t("marketplace.clearFilters")}
                    </Button>
                  )}
                </div>
              ) : (
                visibleInvoices.map((invoice) => (
                  <InvoiceRow key={invoice.id} invoice={invoice} />
                ))
              )}
              {isFetchingNextPage &&
                Array.from({ length: 3 }).map((_, i) => (
                  <InvoiceCardSkeleton key={`skeleton-${i}`} />
                ))}

              {hasNextPage && <div ref={sentinelRefCallback} className="h-4" />}

              {hasNextPage && (
                <div className="flex justify-center py-4">
                  <Button
                    variant="outline"
                    onClick={() => fetchNextPage()}
                    disabled={isFetchingNextPage}
                    data-testid="load-more-btn"
                  >
                    {isFetchingNextPage ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {t("marketplace.loading")}
                      </>
                    ) : (
                      t("marketplace.loadMore", { count: pageSize })
                    )}
                  </Button>
                </div>
              )}

              {!hasNextPage && visibleInvoices.length > 0 && (
                <p
                  className="text-center text-sm text-muted-foreground py-4"
                  data-testid="end-of-results"
                >
                  {t("marketplace.noMore")}
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
      <InvoiceComparisonBar />
    </ComparisonProvider>
  );
}

export default function MarketplacePage() {
  return (
    <Suspense fallback={null}>
      <MarketplacePageContent />
    </Suspense>
  );
}
