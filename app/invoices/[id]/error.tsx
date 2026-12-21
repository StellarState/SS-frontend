"use client";

import { RouteErrorFallback } from "@/components/layout/RouteErrorFallback";

export default function InvoiceDetailError({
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
      routeGroup="invoices"
      title="Invoice unavailable"
      description="We couldn't load this invoice right now. You can retry or return to the marketplace."
      backHref="/marketplace"
      backLabel="Back to Marketplace"
    />
  );
}
