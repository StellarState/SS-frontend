
import { InvoiceDetailView } from "@/components/invoices/InvoiceDetailView";

/** Canonical invoice detail route (issue #376). */
export default async function InvoiceDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;

  return (
    <main className="container mx-auto px-4 py-8 pb-24">
      <InvoiceDetailView invoiceId={params.id} />
    </main>
  );
}
