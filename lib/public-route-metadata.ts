import type { Metadata } from "next";

export const publicRoutes = {
  "": [
    "Invoice financing on Stellar",
    "Explore invoice financing and creator-key markets on Stellar."
  ],
  "about": [
    "About StellarSettle",
    "Learn how StellarSettle connects invoice issuers and investors on Stellar."
  ],
  "help": [
    "Help Centre",
    "Find help with wallets, invoice financing, payments and account settings."
  ],
  "terms": [
    "Terms of Service",
    "Read the terms for using StellarSettle and its invoice financing marketplace."
  ],
  "privacy": [
    "Privacy Policy",
    "Find out how StellarSettle handles your information and privacy requests."
  ],
  "trust": [
    "Trust and Safety",
    "Learn about StellarSettle’s platform safeguards and disclosures."
  ],
  "status": [
    "Platform status",
    "Check the status of the StellarSettle application and its services."
  ],
  "fees": [
    "Fees",
    "Understand invoice funding, settlement and platform fees before using StellarSettle."
  ],
  "fees/calculator": [
    "Fee calculator",
    "Estimate marketplace costs using the StellarSettle fee calculator."
  ],
  "marketplace": [
    "Invoice marketplace",
    "Browse invoice financing opportunities available through StellarSettle."
  ],
  "marketplace/calculator": [
    "Investment calculator",
    "Estimate potential outcomes for an invoice funding scenario."
  ],
  "marketplace/compare": [
    "Compare invoices",
    "Compare invoice financing opportunities side by side."
  ],
  "marketplace/invoice-leaderboard": [
    "Invoice leaderboard",
    "Discover invoice rankings across the StellarSettle marketplace."
  ],
  "marketplace/leaderboard": [
    "Marketplace leaderboard",
    "Explore the marketplace rankings on StellarSettle."
  ],
  "marketplace/offers": [
    "Market offers",
    "Browse available offers on the StellarSettle marketplace."
  ],
  "marketplace/pools": [
    "Invoice pools",
    "Browse pools that group invoices for financing."
  ],
  "marketplace/resale": [
    "Resale marketplace",
    "Explore invoices listed for resale on StellarSettle."
  ],
  "marketplace/swaps": [
    "Invoice swaps",
    "Explore the StellarSettle invoice swap marketplace."
  ],
  "waitlist": [
    "Waitlist status",
    "Check your StellarSettle waitlist position and referral progress."
  ]
} as const;
export type PublicRoute = keyof typeof publicRoutes;

export const noIndex: Metadata = { robots: { index: false, follow: false } };

export function siteOrigin(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || "https://app.stellarstate.io";
  try {
    const url = new URL(configured);
    if (url.protocol === "https:" || url.protocol === "http:") return new URL(url.origin);
  } catch { /* invalid configuration uses the documented default */ }
  return new URL("https://app.stellarstate.io");
}

export function publicMetadata(path: string, title: string, description: string): Metadata {
  const cleanPath = `/${path}`;
  const label = `${title} | StellarSettle`;
  const url = new URL(cleanPath, siteOrigin());
  return {
    title: label,
    description,
    robots: { index: true, follow: true },
    alternates: { canonical: url },
    openGraph: { type: "website", title: label, description, url, siteName: "StellarSettle" },
    twitter: { card: "summary", title: label, description },
  };
}

export function staticMetadata(route: PublicRoute): Metadata {
  const [title, description] = publicRoutes[route];
  return publicMetadata(route, title, description);
}
