import { RouteLoadingRegion } from "@/components/ui/skeletons";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function KycLoading() {
  return (
    <RouteLoadingRegion
      label="Loading verification status"
      className="container mx-auto max-w-3xl px-4 py-8 space-y-6"
    >
      <Skeleton className="h-8 w-56" />
      <Card>
        <CardHeader className="space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-36" />
        </CardContent>
      </Card>
    </RouteLoadingRegion>
  );
}
