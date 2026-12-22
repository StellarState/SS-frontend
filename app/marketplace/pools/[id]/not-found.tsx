import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function PoolNotFound() {
  return (
    <RouteNotFoundFallback
      title="Pool not found"
      description="The requested liquidity pool does not exist or has closed."
      backHref="/marketplace/pools"
      backLabel="View Pools"
      testId="pool-not-found"
    />
  );
}
