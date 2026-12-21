"use client";

import { RouteErrorFallback } from "@/components/layout/RouteErrorFallback";

export default function DashboardError({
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
      routeGroup="dashboard"
      title="Dashboard unavailable"
      description="We couldn't load your dashboard right now. You can retry or browse the marketplace."
      backHref="/marketplace"
      backLabel="Go to Marketplace"
    />
  );
}
