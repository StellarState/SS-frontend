"use client";

import { Badge } from "@/components/ui/badge";
import { formatNumber } from "@/lib/format";
import { formatDate, formatDateTime } from "@/src/i18n/formatting";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useFollowUnderwriter, useUnderwriterProfile } from "@/hooks/useReviewWorkflows";
import { availableUnderwriterCapacity, underwriterReputation } from "@/lib/underwriterProfile";
import { Checkbox } from "@/components/ui/checkbox";

function formatUnderwriterAmount(value: number): string {
  return `${formatNumber(value, { maximumFractionDigits: 2 })} XLM`;
}

export function UnderwriterPublicProfile({ address }: { address: string }) {
  const { jwt, address: viewer } = useAuth();
  const profileQuery = useUnderwriterProfile(address);
  const followMutation = useFollowUnderwriter(address);

  if (profileQuery.isLoading) return <div className="space-y-4" data-testid="underwriter-profile-loading"><Skeleton className="h-24 w-full" /><Skeleton className="h-48 w-full" /></div>;
  if (profileQuery.error || !profileQuery.data) return <p role="alert" className="text-sm text-destructive" data-testid="underwriter-profile-error">Could not load underwriter profile.</p>;

  const profile = profileQuery.data;
  const reputation = underwriterReputation(profile);
  const available = availableUnderwriterCapacity(profile);
  const isSelf = viewer === profile.address;

  return (
    <div className="space-y-6" data-testid="underwriter-public-profile">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b pb-4"><div><h1 className="text-2xl font-semibold">{profile.display_name || "Underwriter"}</h1><p className="mt-1 break-all font-mono text-sm text-muted-foreground">{profile.address}</p></div><div className="flex flex-wrap items-center gap-2">{reputation === null ? <Badge variant="outline">No resolved track record</Badge> : <Badge variant={reputation >= 80 ? "default" : reputation >= 50 ? "secondary" : "destructive"}>{reputation.toFixed(0)} reputation</Badge>}{!isSelf && <Button type="button" variant={profile.followed ? "outline" : "default"} disabled={!jwt || followMutation.isPending} onClick={() => followMutation.mutate({ followed: !profile.followed, alerts_enabled: profile.followed ? profile.alerts_enabled : true })} data-testid="underwriter-follow">{profile.followed ? "Following" : "Follow underwriter"}</Button>}</div></header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Underwriter performance">
        <Card><CardHeader className="pb-2"><CardDescription>Available capacity</CardDescription><CardTitle className="text-xl">{formatUnderwriterAmount(available)}</CardTitle></CardHeader><CardContent><p className="text-xs text-muted-foreground">of {formatUnderwriterAmount(profile.total_capacity)} total capacity</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Active cover</CardDescription><CardTitle className="text-xl">{formatUnderwriterAmount(profile.active_cover)}</CardTitle></CardHeader><CardContent><p className="text-xs text-muted-foreground">{profile.active_cover_count} active positions</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Settled invoices</CardDescription><CardTitle className="text-xl">{profile.settled_invoices}</CardTitle></CardHeader><CardContent><p className="text-xs text-muted-foreground">Completed cover obligations</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Losses absorbed</CardDescription><CardTitle className="text-xl">{formatUnderwriterAmount(profile.losses_absorbed)}</CardTitle></CardHeader><CardContent><p className="text-xs text-muted-foreground">{profile.defaulted_invoices} defaulted invoices</p></CardContent></Card>
      </section>

      <Card data-testid="underwriter-reputation-card"><CardHeader><CardTitle className="text-base">Track record</CardTitle><CardDescription>Reputation is calculated from settled and defaulted covered invoices.</CardDescription></CardHeader><CardContent className="space-y-3"><div className="flex items-center justify-between text-sm"><span>Settled</span><span>{profile.settled_invoices}</span></div><div className="flex items-center justify-between text-sm"><span>Defaulted</span><span>{profile.defaulted_invoices}</span></div>{reputation !== null && <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${reputation}%` }} /></div>}<p className="text-xs text-muted-foreground">{reputation === null ? "Reputation will appear after a covered invoice is resolved." : `${reputation.toFixed(1)}% of resolved cover obligations settled without default.`}</p></CardContent></Card>

      {!isSelf && <section className="flex flex-wrap items-center justify-between gap-3 border-y py-3"><div><p className="text-sm font-medium">Status alerts</p><p className="text-xs text-muted-foreground">Receive updates when this underwriter&apos;s capacity or record changes.</p></div><label className="flex items-center gap-2 text-sm"><Checkbox checked={profile.alerts_enabled} disabled={!jwt || !profile.followed || followMutation.isPending} onChange={(event) => followMutation.mutate({ followed: true, alerts_enabled: event.target.checked })} data-testid="underwriter-alerts-toggle" />Enabled</label>{!jwt && <p className="basis-full text-xs text-muted-foreground">Authenticate to follow and configure alerts.</p>}</section>}

      <Card><CardHeader><CardTitle className="text-base">Stake history</CardTitle></CardHeader><CardContent>{profile.stakes.length === 0 ? <p className="text-sm text-muted-foreground">No stake history available.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Invoice</th><th className="py-2 text-right">Stake</th><th className="py-2">Status</th><th className="py-2">Date</th></tr></thead><tbody className="divide-y">{profile.stakes.map((stake) => <tr key={stake.invoice_id}><td className="py-2">{stake.invoice_title}</td><td className="py-2 text-right">{formatUnderwriterAmount(stake.amount)}</td><td className="py-2 capitalize">{stake.status}</td><td className="py-2">{formatDate(stake.created_at)}</td></tr>)}</tbody></table></div>}</CardContent></Card>

      <Card><CardHeader><CardTitle className="text-base">Slashing history</CardTitle></CardHeader><CardContent>{profile.slashing_history.length === 0 ? <p className="text-sm text-muted-foreground">No slashing events recorded.</p> : <div className="divide-y">{profile.slashing_history.map((event) => <div key={event.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><div><p className="font-medium">{event.reason}</p><p className="text-xs text-muted-foreground">Invoice {event.invoice_id} · {formatDateTime(event.created_at)}</p></div><span className="text-destructive">−{formatUnderwriterAmount(event.amount)}</span></div>)}</div>}</CardContent></Card>
    </div>
  );
}
