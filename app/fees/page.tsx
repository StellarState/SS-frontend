import Link from "next/link";
import { Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FeeScheduleContent } from "@/components/fees/FeeScheduleContent";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Fee Schedule — StellarState" };

export default function FeesPage() {
  return (
    <main className="container mx-auto px-4 py-8 space-y-6">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold">Fee Schedule</h1>
        <p className="text-muted-foreground">
          Transparent breakdown of all platform fees with worked examples and
          industry comparisons.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link href="/fees/calculator">
            <Calculator className="size-4" />
            Compare fee scenarios
          </Link>
        </Button>
      </header>

      <FeeScheduleContent />
    </main>
  );
}
