import Link from "next/link";
import { usePageTitle } from "@/hooks/usePageTitle";
import {
  fetchFeeSchedule,
  INDUSTRY_BENCHMARKS,
  fetchPublicFeeHistory,
  type FeeScheduleResponse,
  type IndustryBenchmark,
  type FeeChangeLogEntry,
} from "@/lib/api/fees";
import {
  FEE_TYPE_ORDER,
  SAMPLE_INVESTMENT,
  computeWorkedFeeExamples,
  formatFeeCurrency as formatCurrency,
} from "@/lib/fees";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertCircle, Calculator, BarChart3, ExternalLink, Info, CheckCircle, History } from "lucide-react";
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
