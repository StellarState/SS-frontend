import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function KeyNotFound() {
  return (
    <RouteNotFoundFallback
      title="API key not found"
      description="The requested API key does not exist or has been revoked."
      backHref="/keys/usage"
      backLabel="Key Usage"
      testId="key-not-found"
    />
  );
}
