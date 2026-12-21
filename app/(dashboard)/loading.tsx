import {
  PortfolioRowSkeleton,
  ProfileStatsSkeleton,
  RouteLoadingRegion,
} from "@/components/ui/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <RouteLoadingRegion
      label="Loading dashboard"
      className="container mx-auto px-4 py-8 space-y-8"
    >
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <ProfileStatsSkeleton />
      <div className="space-y-3" data-testid="dashboard-loading-rows">
        <Skeleton className="h-6 w-40" />
        <PortfolioRowSkeleton />
        <PortfolioRowSkeleton />
        <PortfolioRowSkeleton />
      </div>
    </RouteLoadingRegion>
  );
}
