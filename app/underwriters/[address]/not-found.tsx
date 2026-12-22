import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function UnderwriterNotFound() {
  return (
    <RouteNotFoundFallback
      title="Underwriter not found"
      description="The requested underwriter profile could not be found."
      testId="underwriter-not-found"
    />
  );
}
