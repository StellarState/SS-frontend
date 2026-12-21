"use client";

import { ContractRegistryStatus } from "@/components/admin/ContractRegistryStatus";
import { useAuth } from "@/hooks/useAuth";

export default function ContractRegistryPage() {
  const { jwt } = useAuth();

  return (
    <main className="container mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Contract registry</h1>
        <p className="text-sm text-muted-foreground">
          Live deployment versions, compatibility, and upgrade history.
        </p>
      </div>
      <ContractRegistryStatus token={jwt ?? ""} />
    </main>
  );
}
