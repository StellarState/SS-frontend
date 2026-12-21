
import { OperatorsPage } from "@/components/operators/OperatorsPage";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Operators — StellarSettle",
};

// #591 — delegated payout operators.
export default function SettingsOperatorsPage() {
  return (
    <main className="container mx-auto max-w-3xl px-4 py-8">
      <OperatorsPage />
    </main>
  );
}
