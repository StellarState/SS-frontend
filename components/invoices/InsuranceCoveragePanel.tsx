"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useInvoiceInsurance, useSubmitInsuranceClaim } from "@/hooks/useProtectionFlows";
import { canSubmitInsuranceClaim, insuranceClaimIsResolved } from "@/lib/insuranceClaims";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

function money(amount: number, currency: string): string {
  return `${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;
}

export function InsuranceCoveragePanel({ invoiceId }: { invoiceId: string }) {
  const { address, jwt } = useAuth();
  const { data: coverage, isLoading, isError, error } = useInvoiceInsurance(invoiceId);
  const claimMutation = useSubmitInsuranceClaim(invoiceId);
  const [incidentDate, setIncidentDate] = useState("");
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState<File | null>(null);
  const [confirmedSigned, setConfirmedSigned] = useState(false);

  if (isLoading) return <Card data-testid="insurance-coverage-loading"><CardHeader><Skeleton className="h-5 w-48" /></CardHeader><CardContent><Skeleton className="h-16 w-full" /></CardContent></Card>;
  if (isError) return <p role="alert" className="text-sm text-destructive" data-testid="insurance-coverage-error">{error instanceof Error ? error.message : "Could not load insurance coverage."}</p>;

  const claims = coverage?.claims ?? [];
  const canClaim = Boolean(address && jwt && coverage && canSubmitInsuranceClaim(coverage.status, claims));
  const validForm = Boolean(incidentDate && description.trim() && evidence && confirmedSigned);

  const submitClaim = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validForm || !evidence || !canClaim) return;
    claimMutation.mutate({ incident_date: incidentDate, description: description.trim(), signed_evidence: evidence, signed_evidence_confirmed: true }, {
      onSuccess: () => {
        setIncidentDate("");
        setDescription("");
        setEvidence(null);
        setConfirmedSigned(false);
      },
    });
  };

  return (
    <Card data-testid="insurance-coverage-panel">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><CardTitle className="text-base">Insurance coverage</CardTitle><CardDescription>{coverage?.provider ?? "No provider on record"}{coverage?.policy_number ? ` · Policy ${coverage.policy_number}` : ""}</CardDescription></div>
          {coverage && <Badge variant={coverage.status === "active" ? "default" : coverage.status === "expired" ? "destructive" : "outline"}>{coverage.status.replaceAll("_", " ")}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!coverage ? <p className="text-sm text-muted-foreground" data-testid="insurance-no-coverage">No insurance coverage record is available for this invoice.</p> : (
          <>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="text-xs text-muted-foreground">Premium</dt><dd className="mt-1 font-medium">{money(coverage.premium, coverage.premium_currency)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Coverage limit</dt><dd className="mt-1 font-medium">{money(coverage.coverage_limit, coverage.premium_currency)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Deductible</dt><dd className="mt-1 font-medium">{money(coverage.deductible, coverage.premium_currency)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Claim status</dt><dd className="mt-1 font-medium">{claims.length ? claims[0].status : "No claim filed"}</dd></div>
            </dl>

            {coverage.protection_after_resolution && (
              <div className="border-l-2 border-primary pl-3 text-sm" data-testid="insurance-protection-update">
                <p className="font-medium">Protection after resolution</p>
                <p className="text-muted-foreground">{money(coverage.protection_after_resolution.coverage_limit, coverage.premium_currency)} limit · {money(coverage.protection_after_resolution.deductible, coverage.premium_currency)} deductible · {coverage.protection_after_resolution.status}</p>
                <time className="text-xs text-muted-foreground" dateTime={coverage.protection_after_resolution.updated_at}>Updated {new Date(coverage.protection_after_resolution.updated_at).toLocaleString()}</time>
              </div>
            )}

            {claims.length > 0 && (
              <section className="space-y-2" aria-label="Insurance claim history" data-testid="insurance-claim-history">
                <h3 className="text-sm font-semibold">Claims</h3>
                <div className="divide-y border-y">{claims.map((claim) => <div key={claim.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span>Incident {new Date(claim.incident_date).toLocaleDateString()} · filed {new Date(claim.submitted_at).toLocaleDateString()}</span><div className="flex items-center gap-2"><Badge variant={insuranceClaimIsResolved(claim.status) ? "secondary" : "outline"}>{claim.status}</Badge>{claim.payout_amount != null && <span className="font-medium">{money(claim.payout_amount, coverage.premium_currency)}</span>}</div>{claim.resolution_note && <p className="basis-full text-xs text-muted-foreground">{claim.resolution_note}</p>}</div>)}</div>
              </section>
            )}

            {canClaim ? (
              <form className="space-y-3 border-t pt-4" onSubmit={submitClaim} data-testid="insurance-claim-form">
                <h3 className="text-sm font-semibold">File a claim</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1"><Label htmlFor={`claim-date-${invoiceId}`}>Incident date</Label><Input id={`claim-date-${invoiceId}`} type="date" max={new Date().toISOString().slice(0, 10)} value={incidentDate} onChange={(event) => setIncidentDate(event.target.value)} required data-testid="insurance-incident-date" /></div>
                  <div className="space-y-1"><Label htmlFor={`claim-evidence-${invoiceId}`}>Signed evidence</Label><Input id={`claim-evidence-${invoiceId}`} type="file" accept=".pdf,image/*" onChange={(event) => setEvidence(event.target.files?.[0] ?? null)} required data-testid="insurance-signed-evidence" /><p className="text-xs text-muted-foreground">The insurer validates the signed document before processing.</p></div>
                </div>
                <div className="space-y-1"><Label htmlFor={`claim-description-${invoiceId}`}>Incident details</Label><Textarea id={`claim-description-${invoiceId}`} value={description} onChange={(event) => setDescription(event.target.value)} required rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" data-testid="insurance-incident-description" /></div>
                <label className="flex items-start gap-2 text-xs text-muted-foreground"><Checkbox checked={confirmedSigned} onChange={(event) => setConfirmedSigned(event.target.checked)} className="mt-0.5" data-testid="insurance-signed-confirmation" /><span>I confirm the uploaded evidence is signed and accurate.</span></label>
                {claimMutation.error && <p role="alert" className="text-sm text-destructive">{claimMutation.error.message}</p>}
                <div className="flex justify-end"><Button type="submit" disabled={!validForm || claimMutation.isPending} data-testid="submit-insurance-claim">{claimMutation.isPending ? "Submitting…" : "Submit claim"}</Button></div>
              </form>
            ) : <p className="border-t pt-3 text-xs text-muted-foreground">{!address || !jwt ? "Authenticate with an investor wallet to file a claim." : "Claims require active coverage and no claim already under review."}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
