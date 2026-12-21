export interface OfferTerms {
  price_per_fraction: number;
  quantity: number;
  expires_at: string;
}

export interface OfferImpact {
  fair_value_total: number;
  offer_total: number;
  difference: number;
  difference_percentage: number;
}

export function validateOfferTerms(terms: OfferTerms, now: number = Date.now()): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(terms.price_per_fraction) || terms.price_per_fraction <= 0) {
    errors.push("Price per fraction must be greater than zero.");
  }
  if (!Number.isInteger(terms.quantity) || terms.quantity < 1) {
    errors.push("Quantity must be a positive whole number.");
  }
  const expiry = Date.parse(terms.expires_at);
  if (!Number.isFinite(expiry) || expiry <= now) errors.push("Offer expiry must be in the future.");
  return errors;
}

export function offerImpact(price: number, quantity: number, fairValue: number): OfferImpact {
  const offerTotal = price * quantity;
  const fairValueTotal = fairValue * quantity;
  const difference = offerTotal - fairValueTotal;
  return {
    fair_value_total: fairValueTotal,
    offer_total: offerTotal,
    difference,
    difference_percentage: fairValueTotal > 0 ? difference / fairValueTotal * 100 : 0,
  };
}

export function offerExpired(expiresAt: string, now: number = Date.now()): boolean {
  const expiry = Date.parse(expiresAt);
  return !Number.isFinite(expiry) || now >= expiry;
}