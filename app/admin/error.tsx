"use client";

import { RouteErrorFallback } from "@/components/layout/RouteErrorFallback";

export default function AdminError({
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
      routeGroup="admin"
      title="Admin section error"
      description="An unexpected error occurred in the admin console. You can retry or return to the admin overview."
      backHref="/admin"
      backLabel="Back to Admin"
    />
  );
}
