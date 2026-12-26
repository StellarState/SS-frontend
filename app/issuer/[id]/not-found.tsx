import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function IssuerNotFound() {
  return (
    <RouteNotFoundFallback
      title="Issuer not found"
      description="The requested issuer profile could not be found."
      testId="issuer-not-found"
    />
  );
}
