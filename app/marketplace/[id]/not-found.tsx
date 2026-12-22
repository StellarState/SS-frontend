import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function MarketplaceListingNotFound() {
  return (
    <RouteNotFoundFallback
      title="Listing not found"
      description="This marketplace listing could not be found or has already settled."
      testId="marketplace-listing-not-found"
    />
  );
}
