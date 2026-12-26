import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function InvoiceNotFound() {
  return (
    <RouteNotFoundFallback
      title="Invoice not found"
      description="The requested invoice does not exist or is no longer available."
      backHref="/marketplace"
      backLabel="Browse Invoices"
      testId="invoice-not-found"
    />
  );
}
