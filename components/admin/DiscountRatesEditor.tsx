"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDiscountRates } from "@/hooks/useAdminTools";
import { ApiError } from "@/lib/api/shared";
import { isValidEffectiveDate, validateDiscountRates } from "@/lib/adminPricingRules";
import type { DiscountQuotePreview, DiscountRateSchedule } from "@/lib/api/adminTools";
import { NativeSelect } from "@/components/ui/native-select";

const RISK_ORDER = ["A", "B", "C", "D", "E"];
const rateKey = (tier: string, tenor: number) => `${tier}:${tenor}`;

function money(value: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value);
}

export function QuotePreview({ preview, currency }: { preview: DiscountQuotePreview; currency: string }) {
  return (
    <Card data-testid="discount-quote-preview">
      <CardHeader><CardTitle className="text-base">Quote preview</CardTitle><CardDescription>Comparison calculated by the quote service.</CardDescription></CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="border-l-2 pl-3"><p className="text-xs text-muted-foreground">Current schedule · {preview.current.rate_percentage}%</p><p className="mt-1 text-sm">Discount {money(preview.current.discount_amount, currency)}</p><p className="font-semibold">Payout {money(preview.current.payout_amount, currency)}</p></div>
        <div className="border-l-2 border-primary pl-3"><p className="text-xs text-muted-foreground">Proposed schedule · {preview.proposed.rate_percentage}%</p><p className="mt-1 text-sm">Discount {money(preview.proposed.discount_amount, currency)}</p><p className="font-semibold">Payout {money(preview.proposed.payout_amount, currency)}</p></div>
      </CardContent>
    </Card>
  );
}

function ScheduleHistory({ title, rows }: { title: string; rows: DiscountRateSchedule[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="space-y-3" data-testid={title === "Upcoming changes" ? "discount-upcoming" : "discount-history"}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="divide-y border-y">
        {rows.map((entry) => (
          <details key={entry.id} className="py-3">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
              <span><span className="font-medium">Effective {new Date(entry.effective_from).toLocaleDateString()}</span><span className="ml-2 text-sm text-muted-foreground">{entry.note}</span></span>
              <span className="text-xs text-muted-foreground">By {entry.author} · {new Date(entry.created_at).toLocaleString()}</span>
            </summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-3" data-testid={`discount-schedule-rates-${entry.id}`}>
              {entry.rates.map((rate) => <p key={`${rate.risk_tier}-${rate.tenor_days}`} className="text-xs">Tier {rate.risk_tier} · {rate.tenor_label}: <span className="font-medium">{rate.rate_percentage}%</span></p>)}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

export function DiscountRatesEditor() {
  const { data, isLoading, error, update, preview } = useDiscountRates();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("10000");
  const [selectedTier, setSelectedTier] = useState("");
  const [selectedTenor, setSelectedTenor] = useState("");

  useEffect(() => {
    if (!data) return;
    setDrafts(Object.fromEntries(data.current_rates.map((rate) => [rateKey(rate.risk_tier, rate.tenor_days), String(rate.rate_percentage)])));
    setEffectiveFrom(data.effective_from.slice(0, 10));
    setSelectedTier(data.current_rates[0]?.risk_tier ?? "");
    setSelectedTenor(String(data.current_rates[0]?.tenor_days ?? ""));
  }, [data?.effective_from, data?.current_rates]);

  const tiersFromRates = [...new Set(data?.current_rates.map((rate) => rate.risk_tier) ?? [])];
  const tiers = data?.risk_tiers?.length ? data.risk_tiers : tiersFromRates.sort((a, b) => {
    const left = RISK_ORDER.indexOf(a);
    const right = RISK_ORDER.indexOf(b);
    return (left < 0 ? RISK_ORDER.length : left) - (right < 0 ? RISK_ORDER.length : right) || a.localeCompare(b);
  });
  const tenors = data?.tenor_bands
    ? data.tenor_bands.map((band) => [band.tenor_days, band.label] as const).sort(([a], [b]) => a - b)
    : [...new Map((data?.current_rates ?? []).map((rate) => [rate.tenor_days, rate.tenor_label])).entries()].sort(([a], [b]) => a - b);
  const rates = useMemo(() => (data?.current_rates ?? []).map((rate) => ({
    risk_tier: rate.risk_tier,
    tenor_days: rate.tenor_days,
    rate_percentage: drafts[rateKey(rate.risk_tier, rate.tenor_days)] === undefined
      ? rate.rate_percentage
      : Number(drafts[rateKey(rate.risk_tier, rate.tenor_days)]),
  })), [data?.current_rates, drafts]);
  const errors = data ? validateDiscountRates(rates, { riskTiers: tiers, tenorBands: tenors.map(([days]) => days) }) : [];
  const effectiveDateValid = isValidEffectiveDate(effectiveFrom);
  const isDirty = Boolean(data && rates.some((rate) => rate.rate_percentage !== data.current_rates.find((current) => current.risk_tier === rate.risk_tier && current.tenor_days === rate.tenor_days)?.rate_percentage));
  const forbidden = error instanceof ApiError && error.status === 403;

  if (forbidden) return <p role="alert" className="text-sm text-destructive" data-testid="discount-rates-forbidden">Access denied. This wallet is not an admin.</p>;
  if (isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading discount rates…</p>;
  if (error || !data) return <p role="alert" className="text-sm text-destructive">Could not load discount rates.</p>;

  const requestPreview = () => {
    const tenorDays = Number(selectedTenor);
    const sampleAmount = Number(amount);
    if (sampleAmount <= 0 || !Number.isFinite(sampleAmount) || !selectedTier || !Number.isFinite(tenorDays)) return;
    preview.mutate({ amount: sampleAmount, risk_tier: selectedTier, tenor_days: tenorDays, rates });
  };

  return (
    <div className="space-y-6" data-testid="discount-rates-editor">
      <Card>
        <CardHeader><CardTitle>Discount rate table</CardTitle><CardDescription>Rates are percentages by risk tier and tenor. Higher risk tiers must not receive lower rates.</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          {tenors.length === 0 || tiers.length === 0 ? <p className="text-sm text-muted-foreground">The server returned no rate bands.</p> : (
            <div className="overflow-x-auto"><Table data-testid="discount-rate-grid"><TableHeader><TableRow><TableHead>Risk tier</TableHead>{tenors.map(([days, label]) => <TableHead key={days} className="text-right">{label || `${days} days`}</TableHead>)}</TableRow></TableHeader><TableBody>
              {tiers.map((tier) => <TableRow key={tier}><TableHead scope="row">{tier}</TableHead>{tenors.map(([days]) => {
                const key = rateKey(tier, days);
                const rate = data.current_rates.find((item) => item.risk_tier === tier && item.tenor_days === days);
                const value = drafts[key] ?? (rate ? String(rate.rate_percentage) : "");
                const invalid = value === "" || !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100;
                return <TableCell key={days} className="min-w-32"><Input aria-label={`Tier ${tier}, ${days} day discount rate`} type="number" min="0" max="100" step="0.0001" value={value} aria-invalid={invalid} onChange={(event) => setDrafts((current) => ({ ...current, [key]: event.target.value }))} data-testid={`discount-rate-${tier}-${days}`} />{invalid && <span className="text-xs text-destructive">0–100%</span>}</TableCell>;
              })}</TableRow>)}
            </TableBody></Table></div>
          )}
          {errors.map((message) => <p key={message} className="text-xs text-destructive" role="alert">{message}</p>)}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="discount-effective-date">Effective from</Label><Input id="discount-effective-date" type="date" min={new Date().toISOString().slice(0, 10)} value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} data-testid="discount-effective-date" /></div>
            <div className="space-y-1"><Label htmlFor="discount-change-note">Change note</Label><Input id="discount-change-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Reason for this schedule" data-testid="discount-change-note" /></div>
          </div>
          <div className="flex justify-end"><Button type="button" disabled={!isDirty || errors.length > 0 || !effectiveDateValid || !note.trim() || update.isPending} onClick={() => update.mutate({ rates, effective_from: new Date(`${effectiveFrom}T00:00:00.000Z`).toISOString(), note: note.trim() })} data-testid="save-discount-rates">{update.isPending ? "Scheduling…" : "Schedule rate change"}</Button></div>
          {update.error && <p role="alert" className="text-sm text-destructive">{update.error.message}</p>}
        </CardContent>
      </Card>

      <section className="space-y-3" aria-label="Quote preview controls">
        <h2 className="text-lg font-semibold">Sample quote</h2>
        <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <div className="space-y-1"><Label htmlFor="quote-sample-amount">Invoice amount</Label><Input id="quote-sample-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="quote-risk-tier">Risk tier</Label><NativeSelect id="quote-risk-tier" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={selectedTier} onChange={(event) => setSelectedTier(event.target.value)}>{tiers.map((tier) => <option key={tier} value={tier}>{tier}</option>)}</NativeSelect></div>
          <div className="space-y-1"><Label htmlFor="quote-tenor">Tenor band</Label><NativeSelect id="quote-tenor" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={selectedTenor} onChange={(event) => setSelectedTenor(event.target.value)}>{tenors.map(([days, label]) => <option key={days} value={days}>{label || `${days} days`}</option>)}</NativeSelect></div>
          <Button type="button" variant="outline" disabled={preview.isPending || errors.length > 0 || !Number.isFinite(Number(amount)) || Number(amount) <= 0} onClick={requestPreview} data-testid="preview-discount-quote">{preview.isPending ? "Calculating…" : "Preview quote"}</Button>
        </div>
        {preview.error && <p role="alert" className="text-sm text-destructive">Could not calculate sample quote.</p>}
        {preview.data && <QuotePreview preview={preview.data} currency={preview.data.currency ?? "USD"} />}
      </section>

      <ScheduleHistory title="Upcoming changes" rows={data.scheduled_changes} />
      <ScheduleHistory title="Rate change history" rows={data.history} />
    </div>
  );
}
