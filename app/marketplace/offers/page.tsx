"use client";

import { OfferNegotiationPage } from "@/components/marketplace/OfferNegotiationPage";
import { usePageTitle } from "@/hooks/usePageTitle";

export default function NegotiatedOffersPage() {
  usePageTitle("Offer negotiation");
  return <main className="container mx-auto max-w-6xl space-y-6 px-4 py-8"><header><h1 className="text-2xl font-semibold">Offer negotiation</h1><p className="mt-1 text-sm text-muted-foreground">Build signed offers, review incoming proposals, and retain your offer history.</p></header><OfferNegotiationPage /></main>;
}
