
import { CovenantMonitoringDashboard } from "@/components/issuers/CovenantMonitoringDashboard";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Covenant Monitoring — StellarSettle",
};

export default function IssuerCovenantsPage() {

  return (
    <main className="container mx-auto max-w-5xl px-4 py-8">
      <CovenantMonitoringDashboard />
    </main>
  );
}
