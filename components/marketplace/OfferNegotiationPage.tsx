"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAcceptNegotiatedOffer, useCancelNegotiatedOffer, useCreateNegotiatedOffer, useNegotiatedOffers, useOfferQuote, useRejectNegotiatedOffer } from "@/hooks/useReviewWorkflows";
import { useAuth } from "@/hooks/useAuth";
import { useWallet } from "@/context/WalletContext";
import { offerExpired, offerImpact, validateOfferTerms } from "@/lib/secondaryOffers";
import type { NegotiatedOfferStatus, SecondaryOffer } from "@/lib/api/reviewWorkflows";
import { NativeSelect } from "@/components/ui/native-select";

const STATUS_OPTIONS: Array<{ value: "all" | NegotiatedOfferStatus; label: string }> = [
  { value: "all", label: "All offers" },
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

const STATUS_OPTIONS: Array<{ value: "all" | NegotiatedOfferStatus; label: string }> = [
  { value: "all", label: "All offers" },
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

function xlm(amount: number): string {
  return `${amount.toLocaleString(undefined, { maximumFractionDigits: 7 })} XLM`;
}

function OfferInboxRow({
  offer,
  direction,
  busy,
  onAccept,
  onReject,
  onCancel,
}: {
  offer: SecondaryOffer;
  direction: "incoming" | "outgoing";
  busy: boolean;
  onAccept: () => void;
  onReject: () => void;
  onCancel: () => void;
}) {
  const impact = offerImpact(offer.price_per_fraction, offer.quantity, offer.fair_value_per_fraction);
  const expired = offerExpired(offer.expires_at);
  return (
    <article className="space-y-3 py-4" data-testid={`negotiated-offer-${offer.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">{offer.invoice_title}</h3><Badge variant={offer.status === "accepted" ? "default" : offer.status === "rejected" ? "destructive" : "outline"}>{expired && offer.status === "pending" ? "expired · syncing" : offer.status}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{offer.side.toUpperCase()} · {offer.quantity} fractions · {offer.creator} {offer.counterparty ? `↔ ${offer.counterparty}` : ""}</p></div><p className="text-right text-sm font-medium">{xlm(offer.price_per_fraction)} / fraction</p></div>
      <div className="grid gap-2 text-sm sm:grid-cols-3"><p>Fair value: {xlm(offer.fair_value_per_fraction)} / fraction</p><p>Offer total: {xlm(impact.offer_total)}</p><p className={impact.difference > 0 ? "text-amber-700" : "text-muted-foreground"}>Impact vs fair value: {impact.difference > 0 ? "+" : ""}{xlm(impact.difference)} ({impact.difference_percentage.toFixed(1)}%)</p></div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2"><p className="text-xs text-muted-foreground">Expires {new Date(offer.expires_at).toLocaleString()}{offer.note ? ` · ${offer.note}` : ""}</p>{offer.status === "pending" && !expired && <div className="flex gap-2">{direction === "incoming" ? <><Button type="button" size="sm" variant="outline" disabled={busy} onClick={onReject}>Reject</Button><Button type="button" size="sm" disabled={busy} onClick={onAccept} data-testid={`accept-offer-${offer.id}`}>Accept and sign</Button></> : <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>Cancel offer</Button>}</div>}</div>
    </article>
  );
}

export function OfferNegotiationPage() {
  const { address, jwt } = useAuth();
  const wallet = useWallet();
  const [direction, setDirection] = useState<"incoming" | "outgoing">("incoming");
  const [status, setStatus] = useState<"all" | NegotiatedOfferStatus>("all");
  const [invoiceId, setInvoiceId] = useState("");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [counterparty, setCounterparty] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [expiresAt, setExpiresAt] = useState("");
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState<SecondaryOffer | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const offers = useNegotiatedOffers({ direction, ...(status === "all" ? {} : { status }) });
  const quote = useOfferQuote(invoiceId.trim());
  const create = useCreateNegotiatedOffer();
  const accept = useAcceptNegotiatedOffer();
  const reject = useRejectNegotiatedOffer();
  const cancel = useCancelNegotiatedOffer();
  const rows = offers.data ?? [];
  const terms = useMemo(() => {
    const expires = Date.parse(expiresAt);
    return {
      price_per_fraction: Number(price),
      quantity: Number(quantity),
      expires_at: Number.isFinite(expires) ? new Date(expires).toISOString() : "",
    };
  }, [price, quantity, expiresAt]);
  const validation = validateOfferTerms(terms);
  const aboveAvailable = Boolean(quote.data && Number(quantity) > quote.data.available_quantity);
  const canCreate = Boolean(jwt && address && wallet.isConnected && quote.data && validation.length === 0 && !aboveAvailable && !create.isPending);
  const quoteImpact = quote.data ? offerImpact(Number(price), Number(quantity), quote.data.fair_value_per_fraction) : null;

  const submitOffer = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canCreate) return;
    create.mutate({ invoice_id: invoiceId.trim(), side, ...(counterparty.trim() ? { counterparty: counterparty.trim() } : {}), price_per_fraction: terms.price_per_fraction, quantity: terms.quantity, expires_at: terms.expires_at, ...(note.trim() ? { note: note.trim() } : {}) });
  };

  return (
    <div className="space-y-6" data-testid="offer-negotiation-page">
      <Card><CardHeader><CardTitle>Create an offer</CardTitle><CardDescription>Offers become binding only after your wallet signs the prepared Stellar transaction.</CardDescription></CardHeader><CardContent><form onSubmit={submitOffer} className="space-y-4" data-testid="offer-builder">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><div className="space-y-1"><Label htmlFor="offer-invoice-id">Invoice ID</Label><Input id="offer-invoice-id" value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)} placeholder="Invoice reference" data-testid="offer-invoice-id" /></div><div className="space-y-1"><Label htmlFor="offer-side">Offer side</Label><NativeSelect id="offer-side" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={side} onChange={(event) => setSide(event.target.value as typeof side)}><option value="buy">Buy</option><option value="sell">Sell</option></NativeSelect></div><div className="space-y-1"><Label htmlFor="offer-counterparty">Counterparty (optional)</Label><Input id="offer-counterparty" value={counterparty} onChange={(event) => setCounterparty(event.target.value)} placeholder="Stellar address" /></div><div className="space-y-1"><Label htmlFor="offer-price">Price per fraction (XLM)</Label><Input id="offer-price" type="number" min="0.0000001" step="0.0000001" value={price} onChange={(event) => setPrice(event.target.value)} data-testid="offer-price" /></div><div className="space-y-1"><Label htmlFor="offer-quantity">Quantity</Label><Input id="offer-quantity" type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} data-testid="offer-quantity" /></div><div className="space-y-1"><Label htmlFor="offer-expiry">Expiry</Label><Input id="offer-expiry" type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} data-testid="offer-expiry" /></div></div>
        <div className="space-y-1"><Label htmlFor="offer-note">Offer note (optional)</Label><Textarea id="offer-note" value={note} onChange={(event) => setNote(event.target.value)} rows={2} /></div>
        {invoiceId.trim() && (quote.isLoading ? <p className="text-sm text-muted-foreground">Loading fair value…</p> : quote.error ? <p role="alert" className="text-sm text-destructive">Could not load a fair-value reference for this invoice.</p> : quote.data && <div className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-3" data-testid="offer-impact"><p>Fair value: {xlm(quote.data.fair_value_per_fraction)} / fraction</p><p>Available: {quote.data.available_quantity} fractions</p>{quoteImpact && <p>Offer impact: {quoteImpact.difference > 0 ? "+" : ""}{xlm(quoteImpact.difference)} ({quoteImpact.difference_percentage.toFixed(1)}%)</p>}</div>)}
        {validation.map((error) => <p key={error} className="text-xs text-destructive">{error}</p>)}{aboveAvailable && <p role="alert" className="text-xs text-destructive">Quantity exceeds the available fractions.</p>}{create.error && <p role="alert" className="text-sm text-destructive">{create.error.message}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{wallet.isConnected ? `Signing wallet: ${wallet.truncatedAddress}` : "Connect a wallet to sign an offer."}</p><Button type="submit" disabled={!canCreate} data-testid="create-signed-offer">{create.isPending ? "Waiting for signature…" : "Review and sign offer"}</Button></div>
      </form></CardContent></Card>

      <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Offer inbox</h2><div className="flex gap-2"><div className="inline-flex rounded-md border p-1" role="group" aria-label="Offer direction">{(["incoming", "outgoing"] as const).map((value) => <Button key={value} type="button" size="sm" variant={direction === value ? "default" : "ghost"} aria-pressed={direction === value} onClick={() => setDirection(value)}>{value === "incoming" ? "Incoming" : "Outgoing"}</Button>)}</div><NativeSelect aria-label="Offer status" className="h-9 rounded-md border bg-background px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>{STATUS_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</NativeSelect></div></div>
        {offers.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading offers…</p> : offers.error ? <p role="alert" className="text-sm text-destructive">Could not load offer history.</p> : rows.length === 0 ? <p className="border-y py-8 text-center text-sm text-muted-foreground">No offers in this view.</p> : <div className="divide-y border-y" data-testid="offer-inbox">{rows.map((offer) => <OfferInboxRow key={offer.id} offer={offer} direction={direction} busy={accept.isPending || reject.isPending || cancel.isPending} onAccept={() => accept.mutate(offer.id)} onReject={() => { setRejecting(offer); setRejectNote(""); }} onCancel={() => cancel.mutate(offer.id)} />)}</div>}
      </section>

      <Dialog open={Boolean(rejecting)} onOpenChange={(open) => !open && setRejecting(null)}><DialogContent data-testid="reject-offer-dialog"><DialogHeader><DialogTitle>Reject offer</DialogTitle><DialogDescription>The rejection note remains in offer history.</DialogDescription></DialogHeader><div className="space-y-2"><Label htmlFor="offer-reject-note">Rejection note</Label><Textarea id="offer-reject-note" value={rejectNote} onChange={(event) => setRejectNote(event.target.value)} rows={3} data-testid="offer-reject-note" /></div>{reject.error && <p role="alert" className="text-sm text-destructive">{reject.error.message}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setRejecting(null)}>Cancel</Button><Button type="button" variant="destructive" disabled={!rejectNote.trim() || reject.isPending} onClick={() => rejecting && reject.mutate({ offerId: rejecting.id, note: rejectNote.trim() }, { onSuccess: () => setRejecting(null) })} data-testid="confirm-offer-reject">{reject.isPending ? "Rejecting…" : "Reject offer"}</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}
