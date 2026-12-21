
import { EditInvoiceForm } from "@/components/invoices/EditInvoiceForm";

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  return (
    <div className="container mx-auto max-w-2xl px-4 py-8">
      <EditInvoiceForm invoiceId={resolvedParams.id} />
    </div>
  );
}
