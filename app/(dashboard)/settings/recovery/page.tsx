
import { WalletRecoveryChecklist } from "@/components/settings/WalletRecoveryChecklist";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Wallet Recovery — StellarSettle",
};

export default function WalletRecoverySettingsPage() {

  return (
    <main className="container mx-auto max-w-3xl px-4 py-8">
      <WalletRecoveryChecklist />
    </main>
  );
}
