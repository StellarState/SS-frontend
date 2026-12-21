import {
  InvoiceCardSkeleton,
  RouteLoadingRegion,
} from "@/components/ui/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function MarketplaceLoading() {
  return (
    <RouteLoadingRegion
      label="Loading marketplace"
      className="container mx-auto px-4 py-8 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-9 w-56" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-9 w-28" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-8 w-28 rounded-full" />
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-8 w-32 rounded-full" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <InvoiceCardSkeleton />
        <InvoiceCardSkeleton />
        <InvoiceCardSkeleton />
        <InvoiceCardSkeleton />
      </div>
    </RouteLoadingRegion>
  );
}
