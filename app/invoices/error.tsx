"use client";

import { RouteErrorFallback } from "@/components/layout/RouteErrorFallback";

export default function InvoicesError({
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
      title="Invoice error"
      description="We couldn't load this invoice view. Try again or return to the marketplace."
    />
  );
}
