"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CovenantBreachWorkflow } from "@/components/issuers/CovenantBreachWorkflow";
import { useStellarWallet } from "@/hooks/useStellarWallet";
import { usePageTitle } from "@/hooks/usePageTitle";

export default function CovenantBreachPage() {
  usePageTitle("Covenant breach proposals");
  const router = useRouter();
  const { isConnected, isInitializing } = useStellarWallet();

  useEffect(() => {
    if (!isInitializing && !isConnected) router.replace("/connect-wallet");
  }, [isInitializing, isConnected, router]);

  if (isInitializing || !isConnected) return null;

  return (
    <main className="container mx-auto max-w-5xl space-y-6 px-4 py-8">
      <header><h1 className="text-2xl font-semibold">Covenant breach proposals</h1><p className="mt-1 text-sm text-muted-foreground">Review evidence, propose cures, and vote by eligible principal before expiry.</p></header>
      <CovenantBreachWorkflow />
    </main>
  );
}
