import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function IssuersNotFound() {
  return (
    <RouteNotFoundFallback
      title="Issuer not found"
      description="The requested issuer profile could not be found."
      testId="issuers-not-found"
    />
  );
}
