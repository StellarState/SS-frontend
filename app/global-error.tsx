"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { logError } from "@/lib/logger";
import { Sentry, setRouteContext } from "@/src/monitoring/sentry";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Root-level error boundary catching failures in the root layout (#866).
 */
export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    logError("Unhandled root layout error", error);
    try {
      setRouteContext("global");
      Sentry.captureException(error, {
        tags: { route_group: "global" },
        extra: error.digest ? { digest: error.digest } : undefined,
      });
    } catch {
      // Ignore if Sentry is disabled or not initialized
    }
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <main
          role="alert"
          data-testid="global-error-boundary"
          className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-4 py-12 text-center"
        >
          <h1 className="text-2xl font-bold">Application error</h1>
          <p className="text-sm text-muted-foreground">
            Something went wrong loading StellarSettle. You can try again or return to the marketplace.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" onClick={reset}>
              Try again
            </Button>
            <Button variant="outline" asChild>
              <Link href="/marketplace">Go to Marketplace</Link>
            </Button>
          </div>
        </main>
      </body>
    </html>
  );
}
