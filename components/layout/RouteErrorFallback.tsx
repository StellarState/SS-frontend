"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logError } from "@/lib/logger";
import { Sentry, setRouteContext } from "@/src/monitoring/sentry";

interface RouteErrorFallbackProps {
  error: Error & { digest?: string };
  reset: () => void;
  routeGroup: string;
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
}

/**
 * Shared route-group error boundary fallback (#866).
 * Reports the error to Sentry with route context while keeping the surrounding
 * layout navigation intact so the user can retry or navigate elsewhere.
 */
export function RouteErrorFallback({
  error,
  reset,
  routeGroup,
  title = "Something went wrong",
  description = "An unexpected error occurred while loading this section. You can try again or go back.",
  backHref = "/marketplace",
  backLabel = "Go to Marketplace",
}: RouteErrorFallbackProps) {
  useEffect(() => {
    logError(`Unhandled error in ${routeGroup} route`, error);
    try {
      setRouteContext(routeGroup);
      Sentry.captureException(error, {
        tags: { route_group: routeGroup },
        extra: error.digest ? { digest: error.digest } : undefined,
      });
    } catch {
      // Ignore if Sentry is disabled or not initialized
    }
  }, [error, routeGroup]);

  return (
    <main
      role="alert"
      data-testid={`error-boundary-${routeGroup}`}
      className="container mx-auto flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 py-12 text-center"
    >
      <AlertTriangle className="h-10 w-10 text-destructive" aria-hidden="true" />
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button type="button" onClick={reset}>
          Try again
        </Button>
        <Button variant="outline" asChild>
          <Link href={backHref}>{backLabel}</Link>
        </Button>
      </div>
    </main>
  );
}
