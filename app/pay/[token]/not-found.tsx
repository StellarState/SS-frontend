import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function PaymentLinkNotFound() {
  return (
    <RouteNotFoundFallback
      title="Payment link not found"
      description="This payment link is invalid or has expired."
      testId="payment-link-not-found"
    />
  );
}
