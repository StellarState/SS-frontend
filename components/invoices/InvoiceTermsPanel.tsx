import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CURRENT_TERMS_VERSION } from "@/hooks/useAgreement";

interface InvoiceTermsPanelProps {
  invoiceTerms?: string;
  version?: string;
}

export function InvoiceTermsPanel({ invoiceTerms, version }: InvoiceTermsPanelProps) {
  const governingVersion = version || CURRENT_TERMS_VERSION;

  return (
    <Card data-testid="invoice-governing-terms">
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span>Governing terms</span>
          <span className="font-mono text-sm font-normal text-muted-foreground">
            Version {governingVersion}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div>
          <h3 className="font-medium">Invoice terms</h3>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
            {invoiceTerms?.trim() || "No additional invoice-specific terms are listed."}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Investment is also governed by the versioned StellarState participation agreement. See the
          <Link href="/settings/agreements" className="ml-1 underline underline-offset-2 hover:text-foreground">
            accepted terms history
          </Link>
          . Acceptance is required in the investment confirmation.
        </p>
      </CardContent>
    </Card>
  );
}
