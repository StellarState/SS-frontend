
import { EscapeWithdrawPage } from "@/components/escape/EscapeWithdrawPage";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Emergency withdrawal — StellarSettle",
};

// #592 — protocol escape hatch recovery.
export default function EscapePage() {
  return (
    <main className="container mx-auto max-w-3xl px-4 py-8">
      <EscapeWithdrawPage />
    </main>
  );
}
