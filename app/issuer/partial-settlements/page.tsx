"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PartialSettlementAllocationEditor } from "@/components/issuers/PartialSettlementAllocationEditor";
import { useStellarWallet } from "@/hooks/useStellarWallet";
import { usePageTitle } from "@/hooks/usePageTitle";

export default function PartialSettlementPage() {
  usePageTitle("Partial settlements");
  const router = useRouter();
  const { isConnected, isInitializing } = useStellarWallet();

  useEffect(() => {
    if (!isInitializing && !isConnected) router.replace("/connect-wallet");
  }, [isInitializing, isConnected, router]);

  if (isInitializing || !isConnected) return null;

  return (
    <main className="container mx-auto max-w-6xl space-y-6 px-4 py-8">
      <header><h1 className="text-2xl font-semibold">Partial settlement allocation</h1><p className="mt-1 text-sm text-muted-foreground">Reconcile incoming payments, propose investor distributions, and review final receipts.</p></header>
      <PartialSettlementAllocationEditor />
    </main>
  );
}
