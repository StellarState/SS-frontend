import {
  PortfolioRowSkeleton,
  ProfileStatsSkeleton,
} from "@/components/ui/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProfileLoading() {
  return (
    <main
      className="container mx-auto space-y-6 px-4 py-8"
      aria-busy="true"
      data-testid="profile-loading"
    >
      <Skeleton className="h-8 w-44" />
      <ProfileStatsSkeleton />
      <div className="space-y-3">
        <PortfolioRowSkeleton />
        <PortfolioRowSkeleton />
      </div>
    </main>
  );
}
