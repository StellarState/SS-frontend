
import { SnapshotHistoryPage } from "@/components/dashboard/SnapshotHistoryPage";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Snapshot Distributions — StellarSettle",
};

export default function InvestorSnapshotsPage() {

  return (
    <main className="container mx-auto px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Snapshot Distributions</h1>
      <SnapshotHistoryPage />
    </main>
  );
}
