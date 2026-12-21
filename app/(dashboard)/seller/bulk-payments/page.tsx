"use client";

import { useCallback } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { BulkPaymentScheduler } from "@/components/payment/BulkPaymentScheduler";
import { useWallet } from "@/context/WalletContext";
import { submitBulkPaymentWithWallet } from "@/lib/api/bulkPayments";
import type { BulkPaymentRow } from "@/lib/bulkPayment";

export default function BulkPaymentsPage() {
  usePageTitle("Bulk Invoice Payment Scheduler");
  const { address, wallet } = useWallet();

  // Real submission (#816): API prepares the transaction, the connected
  // wallet signs it, and the API confirms settlement before the row is
  // marked paid. No handler exists that can fabricate a hash.
  const handleSubmitPayment = useCallback(
    async (row: BulkPaymentRow) => {
      if (!address) throw new Error("Connect your wallet to submit bulk payments");
      return submitBulkPaymentWithWallet(row, { address, wallet });
    },
    [address, wallet],
  );

  return (
    <main className="container mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Bulk Payment Scheduling</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Import and schedule multi-invoice settlements across date ranges with balance verification.
        </p>
      </div>

      <BulkPaymentScheduler onSubmitPayment={handleSubmitPayment} />
    </main>
  );
}
