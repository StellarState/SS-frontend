
import { DividendClaimPage } from "@/components/dashboard/DividendClaimPage";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dividend Claims — StellarSettle",
};

export default function InvestorDividendsPage() {

  return (
    <main className="container mx-auto px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Dividend Claims</h1>
      <DividendClaimPage />
    </main>
  );
}
