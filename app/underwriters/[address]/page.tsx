
import { UnderwriterPublicProfile } from "@/components/underwriting/UnderwriterPublicProfile";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Underwriter profile — StellarSettle",
};

export default async function UnderwriterProfilePage(props: { params: Promise<{ address: string }> }) {
  const params = await props.params;
  return <main className="container mx-auto max-w-5xl space-y-6 px-4 py-8"><UnderwriterPublicProfile address={params.address} /></main>;
}
