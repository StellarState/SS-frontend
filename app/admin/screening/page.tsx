"use client";

import { AdminReviewToolPage } from "@/components/admin/AdminReviewToolPage";
import { ScreeningReviewQueue } from "@/components/admin/ScreeningReviewQueue";

export default function ScreeningReviewPage() {
  return (
    <AdminReviewToolPage title="AML screening review" description="Review potential sanctions matches, compare matched fields, and record an audited decision.">
      <ScreeningReviewQueue />
    </AdminReviewToolPage>
  );
}
