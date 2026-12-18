"use client";

import { AdminToolPage } from "@/components/admin/AdminToolPage";
import { SuspiciousInvoicesReview } from "@/components/admin/SuspiciousInvoicesReview";

export default function SuspiciousInvoicesPage() {
  return (
    <AdminToolPage
      title="Suspicious invoice review"
      description="Investigate duplicate and anomaly signals, compare linked invoices, and record a review decision."
    >
      <SuspiciousInvoicesReview />
    </AdminToolPage>
  );
}
