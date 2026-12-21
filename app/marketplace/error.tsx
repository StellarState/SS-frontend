"use client";

import { RouteErrorFallback } from "@/components/layout/RouteErrorFallback";

export default function MarketplaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorFallback
      error={error}
      reset={reset}
      routeGroup="marketplace"
      title="Marketplace unavailable"
      description="We couldn't load this marketplace view. You can try again or return to the main marketplace."
      backHref="/marketplace"
      backLabel="Back to Marketplace"
    />
  );
}
