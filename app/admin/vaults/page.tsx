"use client";

import { VaultReconciliationView } from "@/components/admin/VaultReconciliationView";

/** Admin-only route for issue #596. */
export default function VaultsPage() {
  return (
    <main className="container mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Vaults</h1>
        <p className="text-sm text-muted-foreground">
          Per-invoice vault balances checked against the contract holding.
        </p>
      </div>
      <VaultReconciliationView />
    </main>
  );
}
