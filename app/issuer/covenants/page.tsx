"use client";

import { usePageTitle } from "@/hooks/usePageTitle";
import { CovenantMonitoringDashboard } from "@/components/issuers/CovenantMonitoringDashboard";

export default function IssuerCovenantsPage() {
  usePageTitle("Covenant Monitoring");

  return (
    <main className="container mx-auto max-w-5xl px-4 py-8">
      <CovenantMonitoringDashboard />
    </main>
  );
}
