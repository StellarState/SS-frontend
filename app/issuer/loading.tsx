import {
  ProfileStatsSkeleton,
  RouteLoadingRegion,
} from "@/components/ui/skeletons";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function IssuerLoading() {
  return (
    <RouteLoadingRegion
      label="Loading issuer portal"
      className="container mx-auto max-w-6xl px-4 py-8 space-y-6"
    >
      <div className="space-y-2">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <ProfileStatsSkeleton />
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-44" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    </RouteLoadingRegion>
  );
}
