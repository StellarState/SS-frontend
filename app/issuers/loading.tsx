import {
  InvoiceCardSkeleton,
  ProfileStatsSkeleton,
} from "@/components/ui/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function IssuersLoading() {
  return (
    <main
      className="container mx-auto space-y-6 px-4 py-8"
      aria-busy="true"
      data-testid="issuers-loading"
    >
      <Skeleton className="h-8 w-52" />
      <ProfileStatsSkeleton />
      <div className="grid gap-4 md:grid-cols-2">
        <InvoiceCardSkeleton />
        <InvoiceCardSkeleton />
      </div>
    </main>
  );
}
