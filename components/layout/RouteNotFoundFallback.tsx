import Link from "next/link";
import { Button } from "@/components/ui/button";
import { GoToMarketplaceButton } from "@/components/layout/GoToMarketplaceButton";

export interface RouteNotFoundFallbackProps {
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  testId?: string;
}

/**
 * Shared route-level 404 fallback for missing records (#798).
 */
export function RouteNotFoundFallback({
  title = "Record not found",
  description = "The requested record does not exist or may have been removed.",
  backHref,
  backLabel,
  testId = "route-not-found",
}: RouteNotFoundFallbackProps) {
  return (
    <main
      className="container mx-auto flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 py-8 text-center"
      data-testid={testId}
    >
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="max-w-md text-muted-foreground">{description}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {backHref && backLabel ? (
          <Button variant="outline" asChild>
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        ) : null}
        <GoToMarketplaceButton />
      </div>
    </main>
  );
}
