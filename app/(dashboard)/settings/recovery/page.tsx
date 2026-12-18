"use client";

import { WalletRecoveryChecklist } from "@/components/settings/WalletRecoveryChecklist";
import { usePageTitle } from "@/hooks/usePageTitle";

export default function WalletRecoverySettingsPage() {
  usePageTitle("Wallet Recovery");

  return (
    <main className="container mx-auto max-w-3xl px-4 py-8">
      <WalletRecoveryChecklist />
    </main>
  );
}
