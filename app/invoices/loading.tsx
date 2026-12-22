import {
  InvoiceCardSkeleton,
  PortfolioRowSkeleton,
} from "@/components/ui/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function InvoicesLoading() {
  return (
    <main
      className="container mx-auto space-y-6 px-4 py-8"
      aria-busy="true"
      data-testid="invoices-loading"
    >
      <Skeleton className="h-8 w-48" />
      <InvoiceCardSkeleton />
      <div className="space-y-3">
        <PortfolioRowSkeleton />
        <PortfolioRowSkeleton />
      </div>
    </main>
  );
}
