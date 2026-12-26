import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function ProfileNotFound() {
  return (
    <RouteNotFoundFallback
      title="Profile not found"
      description="No account profile was found for this wallet address."
      testId="profile-not-found"
    />
  );
}
