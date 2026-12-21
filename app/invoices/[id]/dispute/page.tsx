
import { DisputeEvidenceTimeline } from "@/components/invoices/DisputeEvidenceTimeline";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Invoice Dispute Evidence Timeline — StellarSettle",
};

export default async function InvoiceDisputePage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;

  return (
    <main className="container mx-auto max-w-5xl px-4 py-8 pb-24">
      <DisputeEvidenceTimeline invoiceId={params.id} />
    </main>
  );
}
