"use client";

import { AdminToolPage } from "@/components/admin/AdminToolPage";
import { PayoutConsole } from "@/components/admin/PayoutConsole";

export default function PayoutConsolePage() {
  return (
    <AdminToolPage
      title="Payout reconciliation"
      description="Inspect failed and pending transfers, match unmatched payments, and retry with a fee preview."
    >
      <PayoutConsole />
    </AdminToolPage>
  );
}
