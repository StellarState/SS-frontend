"use client";

import { AdminToolPage } from "@/components/admin/AdminToolPage";
import { RiskWeightsEditor } from "@/components/admin/RiskWeightsEditor";

export default function RiskWeightsPage() {
  return (
    <AdminToolPage
      title="Risk scoring weights"
      description="Preview score changes, publish a version, and review or restore prior configurations."
    >
      <RiskWeightsEditor />
    </AdminToolPage>
  );
}
