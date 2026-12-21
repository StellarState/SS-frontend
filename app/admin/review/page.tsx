"use client";

import { AdminInvoiceReviewQueue } from "@/components/admin/AdminInvoiceReviewQueue";

export default function AdminReviewPage() {
  return (
    <main className="container mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">Invoice Review Queue</h1>
      <AdminInvoiceReviewQueue />
    </main>
  );
}
