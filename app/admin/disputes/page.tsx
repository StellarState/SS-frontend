"use client";

import { AdminDisputesConsole } from "@/components/admin/AdminDisputesConsole";
import { AdminReviewToolPage } from "@/components/admin/AdminReviewToolPage";

export default function AdminDisputesPage() {
  return (
    <AdminReviewToolPage title="Dispute resolution" description="Assign cases, review submitted evidence, and record a resolution with its follow-on action.">
      <AdminDisputesConsole />
    </AdminReviewToolPage>
  );
}
